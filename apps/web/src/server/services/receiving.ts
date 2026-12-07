import { and, asc, desc, eq, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import type {
  CreateGoodsReceiptInput,
  GoodsReceiptDetail,
  GoodsReceiptListItem,
} from "@workshop/contracts";
import {
  calculatePurchaseOrderLineTotal,
  canReadPurchaseOrders,
  canReceivePurchaseOrders,
  formatGoodsReceiptNumber,
  formatQuantity,
  formatQuantityFixed,
  parseQuantity,
  parseSignedQuantity,
  periodForInstant,
  type Actor,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import {
  auditEvents,
  goodsReceiptLines,
  goodsReceipts,
  inventoryStock,
  parts,
  purchaseOrderLines,
  purchaseOrders,
  stockMovements,
  users,
} from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { type Tx } from "./idempotency";
import { resolveActiveOutlet } from "./outlet-scope";

type Executor = Database | Tx;

const RECEIPT_NUMBER_CONSTRAINT = "goods_receipts_outlet_number_unique";
const RECEIVABLE_STATUSES = ["ordered", "partially_received"];

function isReceiptNumberConflict(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === "23505" && candidate.constraint === RECEIPT_NUMBER_CONSTRAINT) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

async function requirePurchaseOrder(
  exec: Executor,
  outletId: string,
  purchaseOrderId: string,
): Promise<{ id: string; poNumber: string; status: string }> {
  const [row] = await exec
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      status: purchaseOrders.status,
    })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.id, purchaseOrderId), eq(purchaseOrders.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("PURCHASE_ORDER_NOT_FOUND");
  return row;
}

export async function listGoodsReceiptsPage(
  actor: Actor,
  outletId: string,
  purchaseOrderId: string,
  query: { cursor?: string; limit: number },
): Promise<{ data: GoodsReceiptListItem[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadPurchaseOrders(actor, outletId)) {
    throw forbidden("PURCHASE_ORDER_READ_FORBIDDEN");
  }
  await requirePurchaseOrder(getDb(), outletId, purchaseOrderId);

  const conditions: SQL[] = [
    eq(goodsReceipts.outletId, outletId),
    eq(goodsReceipts.purchaseOrderId, purchaseOrderId),
  ];
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const receivedAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(goodsReceipts.receivedAt, receivedAt),
        and(eq(goodsReceipts.receivedAt, receivedAt), lt(goodsReceipts.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select({
      id: goodsReceipts.id,
      receiptNumber: goodsReceipts.receiptNumber,
      receivedAt: goodsReceipts.receivedAt,
      receivedById: users.id,
      receivedByName: users.name,
      lineCount: sql<number>`(
        select count(*)::int from goods_receipt_lines grl
        where grl.goods_receipt_id = ${goodsReceipts.id}
      )`,
    })
    .from(goodsReceipts)
    .innerJoin(users, eq(users.id, goodsReceipts.receivedBy))
    .where(and(...conditions))
    .orderBy(desc(goodsReceipts.receivedAt), desc(goodsReceipts.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map((row) => ({
      id: row.id,
      receiptNumber: row.receiptNumber,
      receivedAt: row.receivedAt.toISOString(),
      receivedBy: { id: row.receivedById, name: row.receivedByName },
      lineCount: row.lineCount,
    })),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.receivedAt.toISOString()], last.id) }
      : {}),
  };
}

export async function createGoodsReceipt(
  actor: Actor,
  outletId: string,
  purchaseOrderId: string,
  input: CreateGoodsReceiptInput,
): Promise<GoodsReceiptDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReceivePurchaseOrders(actor, outletId)) {
    throw forbidden("RECEIVING_WRITE_FORBIDDEN");
  }

  try {
    const receiptId = await getDb().transaction(async (tx) => {
      const po = await requirePurchaseOrderLocked(tx, outletId, purchaseOrderId);
      if (!RECEIVABLE_STATUSES.includes(po.status)) {
        throw new ApiError(409, "PURCHASE_ORDER_NOT_RECEIVABLE", "PO tidak dapat diterima", {
          status: po.status,
        });
      }

      const poLines = await tx
        .select({
          id: purchaseOrderLines.id,
          partId: purchaseOrderLines.partId,
          quantityOrdered: purchaseOrderLines.quantityOrdered,
          quantityReceived: purchaseOrderLines.quantityReceived,
          unitCost: purchaseOrderLines.unitCost,
        })
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId))
        .orderBy(asc(purchaseOrderLines.id))
        .for("update");

      const partRows = poLines.length
        ? await tx
            .select({ id: parts.id, sku: parts.sku, name: parts.name, unit: parts.unit })
            .from(parts)
            .where(
              inArray(
                parts.id,
                poLines.map((line) => line.partId),
              ),
            )
        : [];
      const partById = new Map(partRows.map((part) => [part.id, part]));
      const lineById = new Map(poLines.map((line) => [line.id, line]));

      for (const inputLine of input.lines) {
        if (!lineById.has(inputLine.purchaseOrderLineId)) {
          throw new ApiError(422, "RECEIPT_LINE_MISMATCH", "Baris PO tidak termasuk PO ini", {
            purchaseOrderLineId: inputLine.purchaseOrderLineId,
          });
        }
      }

      const prepared = input.lines.map((inputLine) => {
        const line = lineById.get(inputLine.purchaseOrderLineId);
        if (!line) throw new Error("PO line missing after validation");
        const part = partById.get(line.partId);
        if (!part) throw notFound("PART_NOT_FOUND");
        return {
          line,
          part,
          requested: parseQuantity(inputLine.quantityReceived),
          quantityReceived: inputLine.quantityReceived,
        };
      });

      const violations: {
        purchaseOrderLineId: string;
        partId: string;
        partSku: string;
        ordered: string;
        received: string;
        requested: string;
        remaining: string;
      }[] = [];
      for (const item of prepared) {
        const ordered = parseQuantity(item.line.quantityOrdered);
        const received = parseQuantity(item.line.quantityReceived);
        const remaining = ordered - received;
        if (item.requested > remaining) {
          violations.push({
            purchaseOrderLineId: item.line.id,
            partId: item.line.partId,
            partSku: item.part.sku,
            ordered: formatQuantityFixed(ordered),
            received: formatQuantityFixed(received),
            requested: formatQuantityFixed(item.requested),
            remaining: formatQuantityFixed(remaining),
          });
        }
      }
      if (violations.length > 0) {
        throw new ApiError(
          422,
          "RECEIPT_EXCEEDS_REMAINING",
          "Jumlah diterima melebihi sisa pesanan",
          { lines: violations },
        );
      }

      const now = new Date();
      const period = periodForInstant(now);
      const [countRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(goodsReceipts)
        .where(eq(goodsReceipts.purchaseOrderId, purchaseOrderId));
      const receiptNumber = formatGoodsReceiptNumber({
        period,
        purchaseOrderNumber: po.poNumber,
        sequence: (countRow?.count ?? 0) + 1,
      });

      const [receipt] = await tx
        .insert(goodsReceipts)
        .values({
          outletId,
          purchaseOrderId,
          receiptNumber,
          receivedAt: now,
          receivedBy: actor.userId,
          notes: input.notes ?? null,
        })
        .returning({ id: goodsReceipts.id });
      if (!receipt) throw new Error("Goods receipt insert returned no row");

      await tx.insert(goodsReceiptLines).values(
        prepared.map((item) => ({
          goodsReceiptId: receipt.id,
          purchaseOrderLineId: item.line.id,
          partId: item.line.partId,
          quantityReceived: item.quantityReceived,
          unitCost: item.line.unitCost,
        })),
      );

      const sortedForStock = [...prepared].sort((left, right) =>
        left.line.partId.localeCompare(right.line.partId),
      );
      for (const item of sortedForStock) {
        await tx
          .insert(inventoryStock)
          .values({
            outletId,
            partId: item.line.partId,
            quantityOnHand: "0",
            minimumQuantity: "0",
          })
          .onConflictDoNothing();
        const [stock] = await tx
          .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
          .from(inventoryStock)
          .where(
            and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, item.line.partId)),
          )
          .for("update")
          .limit(1);
        if (!stock) throw new Error("Stock row missing after insert");
        const next = parseSignedQuantity(stock.quantityOnHand) + item.requested;
        await tx
          .update(inventoryStock)
          .set({ quantityOnHand: formatQuantity(next), updatedAt: now })
          .where(eq(inventoryStock.id, stock.id));
        await tx.insert(stockMovements).values({
          outletId,
          partId: item.line.partId,
          type: "receipt",
          quantityDelta: formatQuantityFixed(item.requested),
          unitCost: item.line.unitCost,
          referenceType: "goods_receipt",
          referenceId: receipt.id,
          note: null,
          createdBy: actor.userId,
        });
      }

      const receivedNow = new Map(prepared.map((item) => [item.line.id, item.requested]));
      for (const line of poLines) {
        const increment = receivedNow.get(line.id);
        if (!increment) continue;
        const next = parseQuantity(line.quantityReceived) + increment;
        await tx
          .update(purchaseOrderLines)
          .set({ quantityReceived: formatQuantity(next) })
          .where(eq(purchaseOrderLines.id, line.id));
      }

      const allReceived = poLines.every((line) => {
        const next = parseQuantity(line.quantityReceived) + (receivedNow.get(line.id) ?? 0n);
        return next === parseQuantity(line.quantityOrdered);
      });
      const anyReceived = poLines.some((line) => {
        const next = parseQuantity(line.quantityReceived) + (receivedNow.get(line.id) ?? 0n);
        return next > 0n;
      });
      const status = allReceived ? "received" : anyReceived ? "partially_received" : "ordered";
      await tx
        .update(purchaseOrders)
        .set({ status, updatedAt: now })
        .where(eq(purchaseOrders.id, purchaseOrderId));

      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "goods_receipt.create",
        entityType: "goods_receipt",
        entityId: receipt.id,
        metadata: {
          goodsReceiptId: receipt.id,
          receiptNumber,
          purchaseOrderId,
          lineCount: prepared.length,
        },
      });
      return receipt.id;
    });
    return await loadGoodsReceiptDetail(getDb(), outletId, receiptId);
  } catch (error) {
    if (isReceiptNumberConflict(error)) {
      throw new ApiError(
        409,
        "GOODS_RECEIPT_NUMBER_TAKEN",
        "Nomor penerimaan sudah dipakai; silakan coba lagi",
      );
    }
    throw error;
  }
}

async function requirePurchaseOrderLocked(
  tx: Tx,
  outletId: string,
  purchaseOrderId: string,
): Promise<{ id: string; poNumber: string; status: string }> {
  const [row] = await tx
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      status: purchaseOrders.status,
    })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.id, purchaseOrderId), eq(purchaseOrders.outletId, outletId)))
    .for("update")
    .limit(1);
  if (!row) throw notFound("PURCHASE_ORDER_NOT_FOUND");
  return row;
}

async function loadGoodsReceiptDetail(
  exec: Executor,
  outletId: string,
  receiptId: string,
): Promise<GoodsReceiptDetail> {
  const [header] = await exec
    .select({
      id: goodsReceipts.id,
      receiptNumber: goodsReceipts.receiptNumber,
      purchaseOrderId: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      poStatus: purchaseOrders.status,
      receivedAt: goodsReceipts.receivedAt,
      receivedById: users.id,
      receivedByName: users.name,
      notes: goodsReceipts.notes,
    })
    .from(goodsReceipts)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, goodsReceipts.purchaseOrderId))
    .innerJoin(users, eq(users.id, goodsReceipts.receivedBy))
    .where(and(eq(goodsReceipts.id, receiptId), eq(goodsReceipts.outletId, outletId)))
    .limit(1);
  if (!header) throw notFound("PURCHASE_ORDER_NOT_FOUND");

  const lineRows = await exec
    .select({
      id: goodsReceiptLines.id,
      purchaseOrderLineId: goodsReceiptLines.purchaseOrderLineId,
      partId: parts.id,
      sku: parts.sku,
      name: parts.name,
      unit: parts.unit,
      quantityReceived: goodsReceiptLines.quantityReceived,
      unitCost: goodsReceiptLines.unitCost,
    })
    .from(goodsReceiptLines)
    .innerJoin(parts, eq(parts.id, goodsReceiptLines.partId))
    .where(eq(goodsReceiptLines.goodsReceiptId, receiptId))
    .orderBy(asc(parts.sku), asc(goodsReceiptLines.id));

  return {
    id: header.id,
    receiptNumber: header.receiptNumber,
    purchaseOrder: {
      id: header.purchaseOrderId,
      poNumber: header.poNumber,
      status: header.poStatus as GoodsReceiptDetail["purchaseOrder"]["status"],
    },
    receivedAt: header.receivedAt.toISOString(),
    receivedBy: { id: header.receivedById, name: header.receivedByName },
    notes: header.notes,
    lines: lineRows.map((line) => ({
      id: line.id,
      purchaseOrderLineId: line.purchaseOrderLineId,
      part: { id: line.partId, sku: line.sku, name: line.name, unit: line.unit },
      quantityReceived: formatQuantityFixed(parseQuantity(line.quantityReceived)),
      unitCost: line.unitCost,
      lineTotal: calculatePurchaseOrderLineTotal(line.quantityReceived, line.unitCost),
    })),
  };
}
