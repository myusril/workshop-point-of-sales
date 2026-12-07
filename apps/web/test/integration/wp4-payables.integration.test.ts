import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  purchaseOrderResponseSchema,
  supplierInvoiceListResponseSchema,
  supplierInvoiceResponseSchema,
  supplierPaymentListResponseSchema,
  supplierPaymentResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, supplierInvoices, supplierPayments } from "@/server/db/schema";
import { POST as createPurchaseOrderRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/route";
import { POST as createReceiptRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/[purchaseOrderId]/receipts/route";
import {
  GET as listSupplierInvoicesRoute,
  POST as createSupplierInvoiceRoute,
} from "@/app/api/v1/outlets/[id]/supplier-invoices/route";
import { GET as getSupplierInvoiceRoute } from "@/app/api/v1/outlets/[id]/supplier-invoices/[supplierInvoiceId]/route";
import {
  GET as listPaymentsRoute,
  POST as createPaymentRoute,
} from "@/app/api/v1/outlets/[id]/supplier-invoices/[supplierInvoiceId]/payments/route";
import { routeContext } from "./wp2-fixtures";
import { nextKey, seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

async function createReceivedPo(cookie = fixture.cookies.owner) {
  const response = await createPurchaseOrderRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders`, {
      method: "POST",
      cookie,
      body: {
        supplierId: fixture.supplierAId,
        lines: [{ partId: fixture.partOilId, quantityOrdered: "10.000", unitCost: "65000.00" }],
      },
    }),
    routeContext({ id: fixture.outletAId }),
  );
  expect(response.status).toBe(201);
  const po = purchaseOrderResponseSchema.parse(await response.json()).data;
  const line = po.lines[0];
  if (!line) throw new Error("PO line fixture missing");
  const receipt = await createReceiptRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders/${po.id}/receipts`, {
      method: "POST",
      cookie,
      body: {
        lines: [{ purchaseOrderLineId: line.id, quantityReceived: "10.000" }],
      },
    }),
    routeContext({ id: fixture.outletAId, purchaseOrderId: po.id }),
  );
  expect(receipt.status).toBe(201);
  return po;
}

async function createPayable(purchaseOrderId: string, overrides: Record<string, unknown> = {}) {
  return createSupplierInvoiceRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/supplier-invoices`, {
      method: "POST",
      cookie: fixture.cookies.owner,
      body: {
        supplierId: fixture.supplierAId,
        purchaseOrderId,
        invoiceNumber: "SUP/INV/2026/001",
        issuedAt: "2026-12-07",
        dueDate: "2027-01-06",
        total: "650000.00",
        ...overrides,
      },
    }),
    routeContext({ id: fixture.outletAId }),
  );
}

async function pay(
  supplierInvoiceId: string,
  body: Record<string, unknown>,
  options: { cookie?: string; key?: string | null } = {},
) {
  const key = options.key === undefined ? nextKey("sup-pay") : options.key;
  return createPaymentRoute(
    wp4Request(
      `/api/v1/outlets/${fixture.outletAId}/supplier-invoices/${supplierInvoiceId}/payments`,
      {
        method: "POST",
        cookie: options.cookie ?? fixture.cookies.owner,
        body,
        ...(key === null ? {} : { idempotencyKey: key }),
      },
    ),
    routeContext({ id: fixture.outletAId, supplierInvoiceId }),
  );
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

async function countPayments(supplierInvoiceId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(supplierPayments)
    .where(eq(supplierPayments.supplierInvoiceId, supplierInvoiceId));
  return row?.count ?? 0;
}

describe("WP4 payables", () => {
  it("creates PO-linked payables with uniqueness, supplier match, status, and safe audit", async () => {
    const po = await createReceivedPo();
    const response = await createPayable(po.id);
    expect(response.status).toBe(201);
    const payable = supplierInvoiceResponseSchema.parse(await response.json()).data;
    expect(payable.invoiceNumber).toBe("SUP/INV/2026/001");
    expect(payable.purchaseOrder).toEqual({ id: po.id, poNumber: po.poNumber });
    expect(payable.total).toBe("650000.00");
    expect(payable.paidAmount).toBe("0.00");
    expect(payable.outstanding).toBe("650000.00");
    expect(payable.status).toBe("unpaid");
    expect(payable.paymentCount).toBe(0);
    expect(payable.createdBy.name).toBe("Test Owner");

    const duplicate = await createPayable(po.id);
    expect(duplicate.status).toBe(409);
    expect((await errorBody(duplicate)).code).toBe("SUPPLIER_INVOICE_NUMBER_TAKEN");

    const mismatch = await createPayable(po.id, { supplierId: fixture.supplierA2Id });
    expect(mismatch.status).toBe(422);
    expect(await errorBody(mismatch)).toEqual(
      expect.objectContaining({
        code: "SUPPLIER_MISMATCH",
        details: {
          supplierId: fixture.supplierA2Id,
          purchaseOrderSupplierId: fixture.supplierAId,
        },
      }),
    );

    const noReceiptPo = await createPurchaseOrderRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          supplierId: fixture.supplierAId,
          lines: [{ partId: fixture.partOilId, quantityOrdered: "1.000", unitCost: "100.00" }],
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const orderedPo = purchaseOrderResponseSchema.parse(await noReceiptPo.json()).data;
    const notInvoiceable = await createPayable(orderedPo.id, {
      invoiceNumber: "SUP/INV/2026/002",
    });
    expect(notInvoiceable.status).toBe(409);
    expect(await errorBody(notInvoiceable)).toEqual(
      expect.objectContaining({
        code: "PURCHASE_ORDER_NOT_INVOICEABLE",
        details: { status: "ordered" },
      }),
    );

    const missingSupplier = await createPayable(po.id, {
      supplierId: "00000000-0000-4000-8000-000000000099",
      invoiceNumber: "SUP/INV/2026/003",
    });
    expect(missingSupplier.status).toBe(404);
    expect((await errorBody(missingSupplier)).code).toBe("SUPPLIER_NOT_FOUND");

    const badDates = await createPayable(po.id, {
      invoiceNumber: "SUP/INV/2026/004",
      issuedAt: "2026-12-31",
      dueDate: "2026-12-01",
    });
    expect(badDates.status).toBe(422);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, payable.id));
    expect(audit?.metadata).toEqual({
      supplierInvoiceId: payable.id,
      invoiceNumber: "SUP/INV/2026/001",
      supplierId: fixture.supplierAId,
      purchaseOrderId: po.id,
      total: "650000.00",
      dueDate: "2027-01-06",
    });

    const list = await listSupplierInvoicesRoute(
      wp4Request(
        `/api/v1/outlets/${fixture.outletAId}/supplier-invoices?q=${encodeURIComponent("SUP/INV/2026/001")}&status=unpaid`,
        { cookie: fixture.cookies.owner },
      ),
      routeContext({ id: fixture.outletAId }),
    );
    expect(list.status).toBe(200);
    const page = supplierInvoiceListResponseSchema.parse(await list.json());
    expect(page.data.map((row) => row.id)).toEqual([payable.id]);

    const detail = await getSupplierInvoiceRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/supplier-invoices/${payable.id}`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, supplierInvoiceId: payable.id }),
    );
    expect(supplierInvoiceResponseSchema.parse(await detail.json()).data.id).toBe(payable.id);

    const crossOutlet = await getSupplierInvoiceRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletBId}/supplier-invoices/${payable.id}`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId, supplierInvoiceId: payable.id }),
    );
    expect(crossOutlet.status).toBe(404);
    expect((await errorBody(crossOutlet)).code).toBe("OUTLET_NOT_FOUND");
  });

  it("records partial and full payments with idempotency, overpayment, and history", async () => {
    const po = await createReceivedPo();
    const invoice = supplierInvoiceResponseSchema.parse(
      await (await createPayable(po.id)).json(),
    ).data;
    const key = nextKey("sup-pay");

    const first = await pay(
      invoice.id,
      { amount: "200000.00", method: "transfer", reference: "TRX-123" },
      { key },
    );
    expect(first.status).toBe(201);
    const firstBody = supplierPaymentResponseSchema.parse(await first.json()).data;
    expect(firstBody.payment.reference).toBe("TRX-123");
    expect(firstBody.payment.createdBy.name).toBe("Test Owner");
    expect(firstBody.invoice).toMatchObject({
      total: "650000.00",
      paidAmount: "200000.00",
      outstanding: "450000.00",
      status: "partial",
    });

    const replay = await pay(
      invoice.id,
      { amount: "200000.00", method: "transfer", reference: "TRX-123" },
      { key },
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    expect(supplierPaymentResponseSchema.parse(await replay.json()).data.payment.id).toBe(
      firstBody.payment.id,
    );

    const conflict = await pay(
      invoice.id,
      { amount: "250000.00", method: "transfer", reference: "TRX-123" },
      { key },
    );
    expect(conflict.status).toBe(409);
    expect((await errorBody(conflict)).code).toBe("IDEMPOTENCY_KEY_CONFLICT");

    const overpay = await pay(invoice.id, { amount: "500000.00", method: "transfer" });
    expect(overpay.status).toBe(422);
    expect(await errorBody(overpay)).toEqual(
      expect.objectContaining({
        code: "SUPPLIER_PAYMENT_EXCEEDS_OUTSTANDING",
        details: { outstanding: "450000.00", requested: "500000.00" },
      }),
    );
    expect(await countPayments(invoice.id)).toBe(1);

    const missingKey = await pay(invoice.id, { amount: "1000.00", method: "cash" }, { key: null });
    expect(missingKey.status).toBe(400);
    expect((await errorBody(missingKey)).code).toBe("IDEMPOTENCY_KEY_REQUIRED");

    const invalidKey = await pay(
      invoice.id,
      { amount: "1000.00", method: "cash" },
      { key: "short" },
    );
    expect(invalidKey.status).toBe(400);
    expect((await errorBody(invalidKey)).code).toBe("IDEMPOTENCY_KEY_INVALID");

    const settled = await pay(invoice.id, { amount: "450000.00", method: "cash" });
    expect(settled.status).toBe(201);
    expect(supplierPaymentResponseSchema.parse(await settled.json()).data.invoice).toMatchObject({
      paidAmount: "650000.00",
      outstanding: "0.00",
      status: "paid",
    });

    const extra = await pay(invoice.id, { amount: "1.00", method: "transfer" });
    expect(extra.status).toBe(422);
    expect(await errorBody(extra)).toEqual(
      expect.objectContaining({
        code: "SUPPLIER_INVOICE_ALREADY_PAID",
        details: { total: "650000.00", paidAmount: "650000.00" },
      }),
    );
    expect(await countPayments(invoice.id)).toBe(2);

    const history = await listPaymentsRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/supplier-invoices/${invoice.id}/payments`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, supplierInvoiceId: invoice.id }),
    );
    const payments = supplierPaymentListResponseSchema.parse(await history.json());
    expect(payments.data).toHaveLength(2);
    expect(payments.data[0]?.method).toBe("cash");

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "supplier_payment.record"),
          eq(auditEvents.entityId, firstBody.payment.id),
        ),
      );
    expect(audit?.metadata).toEqual({
      supplierPaymentId: firstBody.payment.id,
      supplierInvoiceId: invoice.id,
      supplierId: fixture.supplierAId,
      method: "transfer",
      amount: "200000.00",
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain("TRX-123");

    const cashier = await pay(
      invoice.id,
      { amount: "1.00", method: "transfer" },
      { cookie: fixture.cookies.desk },
    );
    expect(cashier.status).toBe(403);
    expect((await errorBody(cashier)).code).toBe("SUPPLIER_PAYMENT_WRITE_FORBIDDEN");

    const cashierHistory = await listPaymentsRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/supplier-invoices/${invoice.id}/payments`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId, supplierInvoiceId: invoice.id }),
    );
    expect(cashierHistory.status).toBe(403);
    expect((await errorBody(cashierHistory)).code).toBe("SUPPLIER_INVOICE_READ_FORBIDDEN");
  });

  it("replays a concurrent duplicate payment under one row", async () => {
    const po = await createReceivedPo();
    const invoice = supplierInvoiceResponseSchema.parse(
      await (await createPayable(po.id)).json(),
    ).data;
    const key = nextKey("sup-pay");
    const body = { amount: "100000.00", method: "transfer", reference: "CONCURRENT" };

    const responses = await Promise.all([
      pay(invoice.id, body, { key }),
      pay(invoice.id, body, { key }),
    ]);
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 201]);
    const bodies = await Promise.all(
      responses.map(async (response) => supplierPaymentResponseSchema.parse(await response.json())),
    );
    expect(bodies[0]?.data.payment.id).toBe(bodies[1]?.data.payment.id);
    expect(await countPayments(invoice.id)).toBe(1);
  });

  it("allows a zero-total payable but never a payment on it", async () => {
    const po = await createReceivedPo();
    const invoice = supplierInvoiceResponseSchema.parse(
      await (
        await createPayable(po.id, {
          invoiceNumber: "SUP/INV/ZERO",
          total: "0.00",
        })
      ).json(),
    ).data;
    expect(invoice.status).toBe("unpaid");
    expect(invoice.outstanding).toBe("0.00");

    const payment = await pay(invoice.id, { amount: "1.00", method: "cash" });
    expect(payment.status).toBe(422);
    expect(await errorBody(payment)).toEqual(
      expect.objectContaining({
        code: "SUPPLIER_INVOICE_ALREADY_PAID",
        details: { total: "0.00", paidAmount: "0.00" },
      }),
    );
    expect(await countPayments(invoice.id)).toBe(0);

    const [row] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(supplierInvoices)
      .where(eq(supplierInvoices.id, invoice.id));
    expect(row?.count).toBe(1);
  });
});
