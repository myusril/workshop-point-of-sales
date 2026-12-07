import { and, asc, desc, eq, gte, ilike, inArray, lt, lte, or, sql, type SQL } from "drizzle-orm";
import type {
  CreatePurchaseOrderInput,
  PurchaseOrderDetail,
  PurchaseOrderListItem,
  PurchaseOrderListQuery,
} from "@workshop/contracts";
import {
  PURCHASE_ORDER_PREFIX,
  PURCHASE_ORDER_SEQUENCE_WIDTH,
  calculatePurchaseOrderLineTotalCents,
  canReadPurchaseOrders,
  canWritePurchaseOrders,
  formatDocumentNumber,
  formatMoney,
  formatQuantityFixed,
  parseQuantity,
  periodForInstant,
  type Actor,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import {
  auditEvents,
  documentSequences,
  goodsReceipts,
  parts,
  purchaseOrderLines,
  purchaseOrders,
  suppliers,
  users,
} from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { type Tx } from "./idempotency";
import { resolveActiveOutlet } from "./outlet-scope";

type Executor = Database | Tx;

const MAX_MONEY_CENTS = 99_999_999_999_999n;
const PO_NUMBER_CONSTRAINT = "purchase_orders_outlet_number_unique";
const WP4_STATUSES = ["ordered", "partially_received", "received"] as const;

type PurchaseOrderHeaderRow = {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: string;
  orderDate: Date;
  total: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdById: string;
  createdByName: string;
};

const purchaseOrderListColumns = {
  id: purchaseOrders.id,
  poNumber: purchaseOrders.poNumber,
  supplierId: suppliers.id,
  supplierName: suppliers.name,
  status: purchaseOrders.status,
  orderDate: purchaseOrders.orderDate,
  total: purchaseOrders.total,
  createdAt: purchaseOrders.createdAt,
  lineCount: sql<number>`(
    select count(*)::int from purchase_order_lines pol
    where pol.purchase_order_id = ${purchaseOrders.id}
  )`,
  receivedLineCount: sql<number>`(
    select count(*)::int from purchase_order_lines pol
    where pol.purchase_order_id = ${purchaseOrders.id}
      and pol.quantity_received = pol.quantity_ordered
  )`,
};

function isPurchaseOrderNumberConflict(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === "23505" && candidate.constraint === PO_NUMBER_CONSTRAINT) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

function toListItem(row: {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: string;
  orderDate: Date;
  total: string;
  createdAt: Date;
  lineCount: number;
  receivedLineCount: number;
}): PurchaseOrderListItem {
  return {
    id: row.id,
    poNumber: row.poNumber,
    supplier: { id: row.supplierId, name: row.supplierName },
    status: row.status as PurchaseOrderListItem["status"],
    orderDate: row.orderDate.toISOString(),
    total: row.total,
    lineCount: row.lineCount,
    receivedLineCount: row.receivedLineCount,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listPurchaseOrdersPage(
  actor: Actor,
  outletId: string,
  query: PurchaseOrderListQuery,
): Promise<{ data: PurchaseOrderListItem[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadPurchaseOrders(actor, outletId)) {
    throw forbidden("PURCHASE_ORDER_READ_FORBIDDEN");
  }

  const conditions: SQL[] = [
    eq(purchaseOrders.outletId, outletId),
    inArray(purchaseOrders.status, WP4_STATUSES),
  ];
  if (query.status !== "all") conditions.push(eq(purchaseOrders.status, query.status));
  if (query.supplierId) conditions.push(eq(purchaseOrders.supplierId, query.supplierId));
  if (query.q) {
    conditions.push(
      or(
        ilike(purchaseOrders.poNumber, `%${query.q}%`),
        ilike(suppliers.name, `%${query.q}%`),
      ) as SQL,
    );
  }
  if (query.from) {
    conditions.push(gte(purchaseOrders.orderDate, new Date(`${query.from}T00:00:00+07:00`)));
  }
  if (query.to) {
    conditions.push(lte(purchaseOrders.orderDate, new Date(`${query.to}T23:59:59.999+07:00`)));
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const orderDate = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(purchaseOrders.orderDate, orderDate),
        and(eq(purchaseOrders.orderDate, orderDate), lt(purchaseOrders.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(purchaseOrderListColumns)
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .where(and(...conditions))
    .orderBy(desc(purchaseOrders.orderDate), desc(purchaseOrders.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toListItem),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.orderDate.toISOString()], last.id) }
      : {}),
  };
}

export async function getPurchaseOrderDetail(
  actor: Actor,
  outletId: string,
  purchaseOrderId: string,
): Promise<PurchaseOrderDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadPurchaseOrders(actor, outletId)) {
    throw forbidden("PURCHASE_ORDER_READ_FORBIDDEN");
  }
  return loadPurchaseOrderDetail(getDb(), outletId, purchaseOrderId);
}

async function loadPurchaseOrderDetail(
  exec: Executor,
  outletId: string,
  purchaseOrderId: string,
): Promise<PurchaseOrderDetail> {
  const [header] = await exec
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      supplierId: suppliers.id,
      supplierName: suppliers.name,
      status: purchaseOrders.status,
      orderDate: purchaseOrders.orderDate,
      total: purchaseOrders.total,
      notes: purchaseOrders.notes,
      createdAt: purchaseOrders.createdAt,
      updatedAt: purchaseOrders.updatedAt,
      createdById: users.id,
      createdByName: users.name,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .innerJoin(users, eq(users.id, purchaseOrders.createdBy))
    .where(and(eq(purchaseOrders.id, purchaseOrderId), eq(purchaseOrders.outletId, outletId)))
    .limit(1);
  if (!header) throw notFound("PURCHASE_ORDER_NOT_FOUND");

  const lineRows = await exec
    .select({
      id: purchaseOrderLines.id,
      partId: parts.id,
      sku: parts.sku,
      name: parts.name,
      unit: parts.unit,
      quantityOrdered: purchaseOrderLines.quantityOrdered,
      quantityReceived: purchaseOrderLines.quantityReceived,
      unitCost: purchaseOrderLines.unitCost,
      lineTotal: purchaseOrderLines.lineTotal,
    })
    .from(purchaseOrderLines)
    .innerJoin(parts, eq(parts.id, purchaseOrderLines.partId))
    .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId))
    .orderBy(asc(parts.sku), asc(purchaseOrderLines.id));

  const [receiptStats] = await exec
    .select({
      receiptCount: sql<number>`count(*)::int`,
      lastReceivedAt: sql<Date | null>`max(${goodsReceipts.receivedAt})`,
    })
    .from(goodsReceipts)
    .where(eq(goodsReceipts.purchaseOrderId, purchaseOrderId));

  const lines = lineRows.map((line) => ({
    id: line.id,
    part: { id: line.partId, sku: line.sku, name: line.name, unit: line.unit },
    quantityOrdered: formatQuantityFixed(parseQuantity(line.quantityOrdered)),
    quantityReceived: formatQuantityFixed(parseQuantity(line.quantityReceived)),
    remaining: formatQuantityFixed(
      parseQuantity(line.quantityOrdered) - parseQuantity(line.quantityReceived),
    ),
    unitCost: line.unitCost,
    lineTotal: line.lineTotal,
  }));

  return {
    ...toListItem({
      ...(header as PurchaseOrderHeaderRow),
      lineCount: lines.length,
      receivedLineCount: lines.filter(
        (line) => parseQuantity(line.quantityReceived) === parseQuantity(line.quantityOrdered),
      ).length,
    }),
    notes: header.notes,
    lines,
    receiptCount: receiptStats?.receiptCount ?? 0,
    lastReceivedAt: receiptStats?.lastReceivedAt
      ? new Date(receiptStats.lastReceivedAt).toISOString()
      : null,
    createdBy: { id: header.createdById, name: header.createdByName },
    updatedAt: header.updatedAt.toISOString(),
  };
}

export async function createPurchaseOrder(
  actor: Actor,
  outletId: string,
  input: CreatePurchaseOrderInput,
): Promise<PurchaseOrderDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWritePurchaseOrders(actor, outletId)) {
    throw forbidden("PURCHASE_ORDER_WRITE_FORBIDDEN");
  }

  try {
    const purchaseOrderId = await getDb().transaction(async (tx) => {
      const [supplier] = await tx
        .select({ id: suppliers.id, isActive: suppliers.isActive })
        .from(suppliers)
        .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.outletId, outletId)))
        .limit(1);
      if (!supplier) throw notFound("SUPPLIER_NOT_FOUND");
      if (!supplier.isActive) {
        throw new ApiError(409, "SUPPLIER_INACTIVE", "Supplier tidak aktif", {
          supplierId: supplier.id,
        });
      }

      const partIds = [...new Set(input.lines.map((line) => line.partId))].sort();
      const partRows = await tx
        .select({ id: parts.id, isActive: parts.isActive })
        .from(parts)
        .where(inArray(parts.id, partIds));
      const partById = new Map(partRows.map((part) => [part.id, part]));
      for (const partId of partIds) {
        const part = partById.get(partId);
        if (!part) throw notFound("PART_NOT_FOUND");
        if (!part.isActive) {
          throw new ApiError(422, "PART_INACTIVE", "Suku cadang tidak aktif", { partId });
        }
      }

      const prepared: {
        partId: string;
        quantityOrdered: string;
        unitCost: string;
        lineTotal: string;
      }[] = [];
      let total = 0n;
      input.lines.forEach((line, index) => {
        const cents = calculatePurchaseOrderLineTotalCents(line.quantityOrdered, line.unitCost);
        if (cents < 0n || cents > MAX_MONEY_CENTS) {
          throw validationFailed([
            { path: `lines.${index}.unitCost`, message: "Nominal melebihi batas numeric(14,2)" },
          ]);
        }
        total += cents;
        prepared.push({
          partId: line.partId,
          quantityOrdered: line.quantityOrdered,
          unitCost: line.unitCost,
          lineTotal: formatMoney(cents),
        });
      });
      if (total > MAX_MONEY_CENTS) {
        throw validationFailed([
          { path: "lines", message: "Total PO melebihi batas numeric(14,2)" },
        ]);
      }

      const now = new Date();
      const period = periodForInstant(now);
      await tx
        .insert(documentSequences)
        .values({ outletId, docType: "purchase_order", period, lastNumber: 0 })
        .onConflictDoNothing();
      const [sequence] = await tx
        .select({ id: documentSequences.id, lastNumber: documentSequences.lastNumber })
        .from(documentSequences)
        .where(
          and(
            eq(documentSequences.outletId, outletId),
            eq(documentSequences.docType, "purchase_order"),
            eq(documentSequences.period, period),
          ),
        )
        .for("update")
        .limit(1);
      if (!sequence) throw new Error("Document sequence row missing after insert");
      const nextNumber = sequence.lastNumber + 1;
      await tx
        .update(documentSequences)
        .set({ lastNumber: nextNumber, updatedAt: now })
        .where(eq(documentSequences.id, sequence.id));
      const poNumber = formatDocumentNumber({
        prefix: PURCHASE_ORDER_PREFIX,
        period,
        sequence: nextNumber,
        width: PURCHASE_ORDER_SEQUENCE_WIDTH,
      });

      const [header] = await tx
        .insert(purchaseOrders)
        .values({
          outletId,
          supplierId: input.supplierId,
          poNumber,
          status: "ordered",
          orderDate: now,
          total: formatMoney(total),
          notes: input.notes ?? null,
          createdBy: actor.userId,
        })
        .returning({ id: purchaseOrders.id });
      if (!header) throw new Error("Purchase order insert returned no row");

      await tx.insert(purchaseOrderLines).values(
        prepared.map((line) => ({
          purchaseOrderId: header.id,
          partId: line.partId,
          quantityOrdered: line.quantityOrdered,
          quantityReceived: "0",
          unitCost: line.unitCost,
          lineTotal: line.lineTotal,
        })),
      );

      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "purchase_order.create",
        entityType: "purchase_order",
        entityId: header.id,
        metadata: {
          purchaseOrderId: header.id,
          poNumber,
          supplierId: input.supplierId,
          lineCount: prepared.length,
          total: formatMoney(total),
        },
      });
      return header.id;
    });
    return await loadPurchaseOrderDetail(getDb(), outletId, purchaseOrderId);
  } catch (error) {
    if (isPurchaseOrderNumberConflict(error)) {
      throw new ApiError(
        409,
        "PURCHASE_ORDER_NUMBER_TAKEN",
        "Nomor PO sudah dipakai; silakan coba lagi",
      );
    }
    throw error;
  }
}
