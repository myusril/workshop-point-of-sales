import { and, asc, eq, gt, gte, ilike, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type {
  CreateSupplierInvoiceInput,
  PayableDetail,
  PayableListItem,
  SupplierInvoiceListQuery,
} from "@workshop/contracts";
import {
  canReadSupplierInvoices,
  canWriteSupplierInvoices,
  parseMoney,
  type Actor,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import {
  auditEvents,
  purchaseOrders,
  supplierInvoices,
  supplierPayments,
  suppliers,
  users,
} from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { decodeCursor, encodeCursor } from "../pagination";
import { jakartaToday, payableColumns, toPayableListItem, type PayableRow } from "./aging";
import { type Tx } from "./idempotency";
import { resolveActiveOutlet } from "./outlet-scope";

type Executor = Database | Tx;

const INVOICE_NUMBER_CONSTRAINT = "supplier_invoices_outlet_number_unique";
const poCreator = alias(users, "po_creator");
const INVOICEABLE_STATUSES = ["partially_received", "received"];

function isInvoiceNumberConflict(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === "23505" && candidate.constraint === INVOICE_NUMBER_CONSTRAINT) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

export async function listSupplierInvoicesPage(
  actor: Actor,
  outletId: string,
  query: SupplierInvoiceListQuery,
): Promise<{ data: PayableListItem[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadSupplierInvoices(actor, outletId)) {
    throw forbidden("SUPPLIER_INVOICE_READ_FORBIDDEN");
  }

  const conditions: SQL[] = [eq(supplierInvoices.outletId, outletId)];
  if (query.status !== "all") conditions.push(eq(supplierInvoices.status, query.status));
  if (query.supplierId) conditions.push(eq(supplierInvoices.supplierId, query.supplierId));
  if (query.purchaseOrderId) {
    conditions.push(eq(supplierInvoices.purchaseOrderId, query.purchaseOrderId));
  }
  if (query.dueFrom) conditions.push(gte(supplierInvoices.dueDate, query.dueFrom));
  if (query.dueTo) conditions.push(lte(supplierInvoices.dueDate, query.dueTo));
  if (query.q) {
    conditions.push(
      or(
        ilike(supplierInvoices.invoiceNumber, `%${query.q}%`),
        ilike(suppliers.name, `%${query.q}%`),
        ilike(purchaseOrders.poNumber, `%${query.q}%`),
      ) as SQL,
    );
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const dueDate = cursor.keys[0];
    if (dueDate === null || dueDate === undefined) {
      throw new ApiError(422, "VALIDATION_FAILED", "Cursor tidak valid", [
        { path: "cursor", message: "Cursor tidak valid" },
      ]);
    }
    conditions.push(
      or(
        gt(supplierInvoices.dueDate, dueDate),
        and(eq(supplierInvoices.dueDate, dueDate), gt(supplierInvoices.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(payableColumns)
    .from(supplierInvoices)
    .innerJoin(suppliers, eq(suppliers.id, supplierInvoices.supplierId))
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, supplierInvoices.purchaseOrderId))
    .where(and(...conditions))
    .orderBy(asc(supplierInvoices.dueDate), asc(supplierInvoices.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const asOf = jakartaToday();
  return {
    data: page.map((row) => toPayableListItem(row, asOf)),
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.dueDate], last.id) } : {}),
  };
}

export async function getSupplierInvoiceDetail(
  actor: Actor,
  outletId: string,
  supplierInvoiceId: string,
): Promise<PayableDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadSupplierInvoices(actor, outletId)) {
    throw forbidden("SUPPLIER_INVOICE_READ_FORBIDDEN");
  }
  return loadSupplierInvoiceDetail(getDb(), outletId, supplierInvoiceId);
}

export async function loadSupplierInvoiceDetail(
  exec: Executor,
  outletId: string,
  supplierInvoiceId: string,
): Promise<PayableDetail> {
  const [row] = await exec
    .select({
      ...payableColumns,
      notes: supplierInvoices.notes,
      createdAt: supplierInvoices.createdAt,
      updatedAt: supplierInvoices.updatedAt,
      createdById: sql<string>`coalesce(${auditEvents.actorUserId}, ${purchaseOrders.createdBy})`,
      createdByName: sql<string>`coalesce(${users.name}, ${poCreator.name})`,
      paymentCount: sql<number>`(
        select count(*)::int from supplier_payments sp
        where sp.supplier_invoice_id = ${supplierInvoices.id}
      )`,
      lastPaymentAt: sql<Date | null>`(
        select max(sp.paid_at) from supplier_payments sp
        where sp.supplier_invoice_id = ${supplierInvoices.id}
      )`,
    })
    .from(supplierInvoices)
    .innerJoin(suppliers, eq(suppliers.id, supplierInvoices.supplierId))
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, supplierInvoices.purchaseOrderId))
    .leftJoin(
      auditEvents,
      and(
        eq(auditEvents.entityType, "supplier_invoice"),
        eq(auditEvents.entityId, supplierInvoices.id),
        eq(auditEvents.action, "supplier_invoice.create"),
      ),
    )
    .leftJoin(users, eq(users.id, auditEvents.actorUserId))
    .leftJoin(poCreator, eq(poCreator.id, purchaseOrders.createdBy))
    .where(and(eq(supplierInvoices.id, supplierInvoiceId), eq(supplierInvoices.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("SUPPLIER_INVOICE_NOT_FOUND");
  const payable = toPayableListItem(row as PayableRow, jakartaToday());
  return {
    ...payable,
    notes: row.notes,
    paymentCount: row.paymentCount,
    lastPaymentAt: row.lastPaymentAt ? new Date(row.lastPaymentAt).toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    createdBy: { id: row.createdById, name: row.createdByName },
  };
}

export async function createSupplierInvoice(
  actor: Actor,
  outletId: string,
  input: CreateSupplierInvoiceInput,
): Promise<PayableDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteSupplierInvoices(actor, outletId)) {
    throw forbidden("SUPPLIER_INVOICE_WRITE_FORBIDDEN");
  }

  try {
    const invoiceId = await getDb().transaction(async (tx) => {
      const [supplier] = await tx
        .select({ id: suppliers.id })
        .from(suppliers)
        .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.outletId, outletId)))
        .limit(1);
      if (!supplier) throw notFound("SUPPLIER_NOT_FOUND");

      const [purchaseOrder] = await tx
        .select({
          id: purchaseOrders.id,
          supplierId: purchaseOrders.supplierId,
          status: purchaseOrders.status,
        })
        .from(purchaseOrders)
        .where(
          and(eq(purchaseOrders.id, input.purchaseOrderId), eq(purchaseOrders.outletId, outletId)),
        )
        .limit(1);
      if (!purchaseOrder) throw notFound("PURCHASE_ORDER_NOT_FOUND");
      if (!INVOICEABLE_STATUSES.includes(purchaseOrder.status)) {
        throw new ApiError(
          409,
          "PURCHASE_ORDER_NOT_INVOICEABLE",
          "PO belum memiliki penerimaan barang",
          { status: purchaseOrder.status },
        );
      }
      if (purchaseOrder.supplierId !== input.supplierId) {
        throw new ApiError(422, "SUPPLIER_MISMATCH", "Supplier tidak cocok dengan PO", {
          supplierId: input.supplierId,
          purchaseOrderSupplierId: purchaseOrder.supplierId,
        });
      }

      const issuedDay = input.issuedAt ?? jakartaToday();
      const [row] = await tx
        .insert(supplierInvoices)
        .values({
          outletId,
          supplierId: input.supplierId,
          purchaseOrderId: input.purchaseOrderId,
          invoiceNumber: input.invoiceNumber,
          issuedAt: new Date(`${issuedDay}T00:00:00+07:00`),
          dueDate: input.dueDate,
          total: input.total,
          paidAmount: "0.00",
          status: "unpaid",
          notes: input.notes ?? null,
        })
        .returning({ id: supplierInvoices.id });
      if (!row) throw new Error("Supplier invoice insert returned no row");

      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "supplier_invoice.create",
        entityType: "supplier_invoice",
        entityId: row.id,
        metadata: {
          supplierInvoiceId: row.id,
          invoiceNumber: input.invoiceNumber,
          supplierId: input.supplierId,
          purchaseOrderId: input.purchaseOrderId,
          total: input.total,
          dueDate: input.dueDate,
        },
      });
      return row.id;
    });
    return await loadSupplierInvoiceDetail(getDb(), outletId, invoiceId);
  } catch (error) {
    if (isInvoiceNumberConflict(error)) {
      throw new ApiError(
        409,
        "SUPPLIER_INVOICE_NUMBER_TAKEN",
        "Nomor invoice supplier sudah dipakai di outlet ini",
      );
    }
    throw error;
  }
}

/** Authoritative non-void paid sum for payment decisions and replay projections. */
export async function supplierInvoicePaidAmount(
  exec: Executor,
  supplierInvoiceId: string,
): Promise<bigint> {
  const [row] = await exec
    .select({ paid: sql<string>`coalesce(sum(${supplierPayments.amount}), 0)::text` })
    .from(supplierPayments)
    .where(
      and(
        eq(supplierPayments.supplierInvoiceId, supplierInvoiceId),
        isNull(supplierPayments.voidedAt),
      ),
    );
  return parseMoney(row?.paid ?? "0");
}
