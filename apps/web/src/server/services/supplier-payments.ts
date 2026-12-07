import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import type {
  RecordSupplierPaymentInput,
  SupplierPayment,
  SupplierPaymentResponse,
} from "@workshop/contracts";
import {
  canReadSupplierInvoices,
  canRecordSupplierPayments,
  formatMoney,
  parseMoney,
  type Actor,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import { auditEvents, supplierInvoices, supplierPayments, users } from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { idempotentCreate, type Tx } from "./idempotency";
import { resolveActiveOutlet } from "./outlet-scope";
import { supplierInvoicePaidAmount } from "./supplier-invoices";

type Executor = Database | Tx;

export async function listSupplierPaymentsPage(
  actor: Actor,
  outletId: string,
  supplierInvoiceId: string,
  query: { cursor?: string; limit: number },
): Promise<{ data: SupplierPayment[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadSupplierInvoices(actor, outletId)) {
    throw forbidden("SUPPLIER_INVOICE_READ_FORBIDDEN");
  }
  const [invoice] = await getDb()
    .select({ id: supplierInvoices.id })
    .from(supplierInvoices)
    .where(and(eq(supplierInvoices.id, supplierInvoiceId), eq(supplierInvoices.outletId, outletId)))
    .limit(1);
  if (!invoice) throw notFound("SUPPLIER_INVOICE_NOT_FOUND");

  const conditions: SQL[] = [
    eq(supplierPayments.outletId, outletId),
    eq(supplierPayments.supplierInvoiceId, supplierInvoiceId),
  ];
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const paidAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(supplierPayments.paidAt, paidAt),
        and(eq(supplierPayments.paidAt, paidAt), lt(supplierPayments.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select({
      id: supplierPayments.id,
      amount: supplierPayments.amount,
      method: supplierPayments.method,
      reference: supplierPayments.reference,
      paidAt: supplierPayments.paidAt,
      voidedAt: supplierPayments.voidedAt,
      createdById: users.id,
      createdByName: users.name,
    })
    .from(supplierPayments)
    .innerJoin(users, eq(users.id, supplierPayments.createdBy))
    .where(and(...conditions))
    .orderBy(desc(supplierPayments.paidAt), desc(supplierPayments.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map((row) => ({
      id: row.id,
      amount: row.amount,
      method: row.method as SupplierPayment["method"],
      reference: row.reference,
      paidAt: row.paidAt.toISOString(),
      voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
      createdBy: { id: row.createdById, name: row.createdByName },
    })),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.paidAt.toISOString()], last.id) }
      : {}),
  };
}

export async function createSupplierPayment(
  actor: Actor,
  outletId: string,
  supplierInvoiceId: string,
  idempotencyKey: string,
  input: RecordSupplierPaymentInput,
): Promise<{ value: SupplierPaymentResponse["data"]; replayed: boolean }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canRecordSupplierPayments(actor, outletId)) {
    throw forbidden("SUPPLIER_PAYMENT_WRITE_FORBIDDEN");
  }

  const endpoint = `supplier_payments.create:${outletId}:${supplierInvoiceId}`;
  return idempotentCreate<SupplierPaymentResponse["data"]>({
    actorId: actor.userId,
    endpoint,
    key: idempotencyKey,
    scope: endpoint,
    input,
    create: (tx) => performSupplierPayment(tx, actor, outletId, supplierInvoiceId, input),
    replay: (tx, ref) =>
      buildSupplierPaymentResponse(tx, outletId, ref.replace(/^supplier_payment:/, "")),
  });
}

async function performSupplierPayment(
  tx: Tx,
  actor: Actor,
  outletId: string,
  supplierInvoiceId: string,
  input: RecordSupplierPaymentInput,
): Promise<{ value: SupplierPaymentResponse["data"]; ref: string }> {
  const [invoice] = await tx
    .select({
      id: supplierInvoices.id,
      invoiceNumber: supplierInvoices.invoiceNumber,
      supplierId: supplierInvoices.supplierId,
      total: supplierInvoices.total,
      status: supplierInvoices.status,
    })
    .from(supplierInvoices)
    .where(and(eq(supplierInvoices.id, supplierInvoiceId), eq(supplierInvoices.outletId, outletId)))
    .for("update")
    .limit(1);
  if (!invoice) throw notFound("SUPPLIER_INVOICE_NOT_FOUND");
  if (invoice.status === "void") {
    throw new ApiError(409, "SUPPLIER_INVOICE_NOT_PAYABLE", "Invoice sudah dibatalkan", {
      status: invoice.status,
    });
  }

  const total = parseMoney(invoice.total);
  const paidBefore = await supplierInvoicePaidAmount(tx, supplierInvoiceId);
  const outstanding = total - paidBefore;
  if (outstanding <= 0n) {
    throw new ApiError(422, "SUPPLIER_INVOICE_ALREADY_PAID", "Utang sudah lunas", {
      total: invoice.total,
      paidAmount: formatMoney(paidBefore),
    });
  }
  const amount = parseMoney(input.amount);
  if (amount > outstanding) {
    throw new ApiError(
      422,
      "SUPPLIER_PAYMENT_EXCEEDS_OUTSTANDING",
      "Nominal pembayaran melebihi sisa utang",
      { outstanding: formatMoney(outstanding), requested: input.amount },
    );
  }

  const now = new Date();
  const [payment] = await tx
    .insert(supplierPayments)
    .values({
      outletId,
      supplierInvoiceId,
      amount: input.amount,
      method: input.method,
      reference: input.reference ?? null,
      paidAt: now,
      createdBy: actor.userId,
    })
    .returning({ id: supplierPayments.id });
  if (!payment) throw new Error("Supplier payment insert returned no row");

  const paidAfter = paidBefore + amount;
  const status = paidAfter <= 0n ? "unpaid" : paidAfter >= total ? "paid" : "partial";
  await tx
    .update(supplierInvoices)
    .set({ paidAmount: formatMoney(paidAfter), status, updatedAt: now })
    .where(eq(supplierInvoices.id, supplierInvoiceId));

  await tx.insert(auditEvents).values({
    outletId,
    actorUserId: actor.userId,
    action: "supplier_payment.record",
    entityType: "supplier_payment",
    entityId: payment.id,
    metadata: {
      supplierPaymentId: payment.id,
      supplierInvoiceId,
      supplierId: invoice.supplierId,
      method: input.method,
      amount: input.amount,
    },
  });

  return {
    value: await buildSupplierPaymentResponse(tx, outletId, payment.id),
    ref: `supplier_payment:${payment.id}`,
  };
}

async function buildSupplierPaymentResponse(
  exec: Executor,
  outletId: string,
  supplierPaymentId: string,
): Promise<SupplierPaymentResponse["data"]> {
  const [payment] = await exec
    .select({
      id: supplierPayments.id,
      supplierInvoiceId: supplierPayments.supplierInvoiceId,
      amount: supplierPayments.amount,
      method: supplierPayments.method,
      reference: supplierPayments.reference,
      paidAt: supplierPayments.paidAt,
      voidedAt: supplierPayments.voidedAt,
      createdById: users.id,
      createdByName: users.name,
    })
    .from(supplierPayments)
    .innerJoin(users, eq(users.id, supplierPayments.createdBy))
    .where(and(eq(supplierPayments.id, supplierPaymentId), eq(supplierPayments.outletId, outletId)))
    .limit(1);
  if (!payment) throw notFound("SUPPLIER_INVOICE_NOT_FOUND");

  const [invoice] = await exec
    .select({
      id: supplierInvoices.id,
      invoiceNumber: supplierInvoices.invoiceNumber,
      total: supplierInvoices.total,
      status: supplierInvoices.status,
    })
    .from(supplierInvoices)
    .where(
      and(
        eq(supplierInvoices.id, payment.supplierInvoiceId),
        eq(supplierInvoices.outletId, outletId),
      ),
    )
    .limit(1);
  if (!invoice) throw notFound("SUPPLIER_INVOICE_NOT_FOUND");

  const paidAmount = await supplierInvoicePaidAmount(exec, invoice.id);
  return {
    payment: {
      id: payment.id,
      amount: payment.amount,
      method: payment.method as SupplierPayment["method"],
      reference: payment.reference,
      paidAt: payment.paidAt.toISOString(),
      voidedAt: payment.voidedAt ? payment.voidedAt.toISOString() : null,
      createdBy: { id: payment.createdById, name: payment.createdByName },
    },
    invoice: {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      total: invoice.total,
      paidAmount: formatMoney(paidAmount),
      outstanding: formatMoney(parseMoney(invoice.total) - paidAmount),
      status: invoice.status as SupplierPaymentResponse["data"]["invoice"]["status"],
    },
  };
}
