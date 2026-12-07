import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  agingResponseSchema,
  purchaseOrderResponseSchema,
  supplierInvoiceResponseSchema,
  supplierPaymentResponseSchema,
} from "@workshop/contracts";
import { closeDb } from "@/server/db";
import { POST as createPurchaseOrderRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/route";
import { POST as createReceiptRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/[purchaseOrderId]/receipts/route";
import { POST as createSupplierInvoiceRoute } from "@/app/api/v1/outlets/[id]/supplier-invoices/route";
import { GET as agingRoute } from "@/app/api/v1/outlets/[id]/supplier-invoices/aging/route";
import { POST as createPaymentRoute } from "@/app/api/v1/outlets/[id]/supplier-invoices/[supplierInvoiceId]/payments/route";
import { routeContext } from "./wp2-fixtures";
import { nextKey, seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

function dueDate(offsetDays: number): string {
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + offsetDays))
    .toISOString()
    .slice(0, 10);
}

async function createReceivedPo(
  outletId: string,
  supplierId: string,
  cookie = fixture.cookies.owner,
) {
  const poResponse = await createPurchaseOrderRoute(
    wp4Request(`/api/v1/outlets/${outletId}/purchase-orders`, {
      method: "POST",
      cookie,
      body: {
        supplierId,
        lines: [{ partId: fixture.partOilId, quantityOrdered: "100.000", unitCost: "1000.00" }],
      },
    }),
    routeContext({ id: outletId }),
  );
  expect(poResponse.status).toBe(201);
  const po = purchaseOrderResponseSchema.parse(await poResponse.json()).data;
  const line = po.lines[0];
  if (!line) throw new Error("PO line fixture missing");
  const receipt = await createReceiptRoute(
    wp4Request(`/api/v1/outlets/${outletId}/purchase-orders/${po.id}/receipts`, {
      method: "POST",
      cookie,
      body: { lines: [{ purchaseOrderLineId: line.id, quantityReceived: "100.000" }] },
    }),
    routeContext({ id: outletId, purchaseOrderId: po.id }),
  );
  expect(receipt.status).toBe(201);
  return po;
}

async function createInvoice(
  purchaseOrderId: string,
  invoiceNumber: string,
  total: string,
  due: string,
  options: {
    outletId?: string;
    supplierId?: string;
    cookie?: string;
  } = {},
) {
  const outletId = options.outletId ?? fixture.outletAId;
  const response = await createSupplierInvoiceRoute(
    wp4Request(`/api/v1/outlets/${outletId}/supplier-invoices`, {
      method: "POST",
      cookie: options.cookie ?? fixture.cookies.owner,
      body: {
        supplierId: options.supplierId ?? fixture.supplierAId,
        purchaseOrderId,
        invoiceNumber,
        dueDate: due,
        total,
      },
    }),
    routeContext({ id: outletId }),
  );
  expect(response.status).toBe(201);
  return supplierInvoiceResponseSchema.parse(await response.json()).data;
}

async function payInvoice(invoiceId: string, amount: string) {
  const response = await createPaymentRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/supplier-invoices/${invoiceId}/payments`, {
      method: "POST",
      cookie: fixture.cookies.owner,
      body: { amount, method: "transfer" },
      idempotencyKey: nextKey("aging-pay"),
    }),
    routeContext({ id: fixture.outletAId, supplierInvoiceId: invoiceId }),
  );
  expect(response.status).toBe(201);
  return supplierPaymentResponseSchema.parse(await response.json()).data;
}

async function getAging(query = "", outletId = fixture.outletAId) {
  const response = await agingRoute(
    wp4Request(`/api/v1/outlets/${outletId}/supplier-invoices/aging${query}`, {
      cookie: fixture.cookies.owner,
    }),
    routeContext({ id: outletId }),
  );
  expect(response.status).toBe(200);
  return agingResponseSchema.parse(await response.json());
}

describe("WP4 aging", () => {
  it("buckets current/1-30/31-60/61-90/>90, excludes paid/void/zero, and paginates", async () => {
    const po = await createReceivedPo(fixture.outletAId, fixture.supplierAId);

    await createInvoice(po.id, "AGE-CURRENT-5", "100000.00", dueDate(5));
    await createInvoice(po.id, "AGE-TODAY", "20000.00", dueDate(0));
    await createInvoice(po.id, "AGE-1", "30000.00", dueDate(-1));
    await createInvoice(po.id, "AGE-30", "40000.00", dueDate(-30));
    await createInvoice(po.id, "AGE-31", "50000.00", dueDate(-31));
    await createInvoice(po.id, "AGE-60", "60000.00", dueDate(-60));
    await createInvoice(po.id, "AGE-61", "70000.00", dueDate(-61));
    await createInvoice(po.id, "AGE-90", "80000.00", dueDate(-90));
    await createInvoice(po.id, "AGE-91", "90000.00", dueDate(-91));
    const paidInvoice = await createInvoice(po.id, "AGE-PAID", "100000.00", dueDate(-100));
    await payInvoice(paidInvoice.id, "100000.00");
    const partialInvoice = await createInvoice(po.id, "AGE-PARTIAL", "100000.00", dueDate(-10));
    await payInvoice(partialInvoice.id, "40000.00");
    await createInvoice(po.id, "AGE-ZERO", "0.00", dueDate(-5));

    const report = await getAging();
    expect(report.data.asOf).toBe(today);
    expect(report.data.currency).toBe("IDR");
    expect(report.data.totalPayables).toBe(10);
    expect(report.data.totalOutstanding).toBe("600000.00");
    expect(report.data.buckets).toEqual([
      { bucket: "current", payableCount: 2, total: "120000.00", outstanding: "120000.00" },
      { bucket: "overdue_1_30", payableCount: 3, total: "170000.00", outstanding: "130000.00" },
      { bucket: "overdue_31_60", payableCount: 2, total: "110000.00", outstanding: "110000.00" },
      { bucket: "overdue_61_90", payableCount: 2, total: "150000.00", outstanding: "150000.00" },
      { bucket: "overdue_90_plus", payableCount: 1, total: "90000.00", outstanding: "90000.00" },
    ]);
    expect(report.data.payables).toHaveLength(10);
    expect(report.data.payables[0]?.invoiceNumber).toBe("AGE-91");
    expect(report.data.payables[0]?.daysOverdue).toBe(91);
    expect(report.data.payables[0]?.bucket).toBe("overdue_90_plus");
    expect(report.data.payables.at(-1)?.invoiceNumber).toBe("AGE-CURRENT-5");
    expect(report.data.payables.at(-1)?.daysOverdue).toBe(-5);
    expect(report.data.payables.at(-1)?.bucket).toBe("current");

    const filtered = await getAging("?bucket=overdue_1_30");
    expect(filtered.data.payables).toHaveLength(3);
    expect(filtered.data.payables.map((row) => row.invoiceNumber).sort()).toEqual([
      "AGE-1",
      "AGE-30",
      "AGE-PARTIAL",
    ]);
    expect(filtered.data.buckets).toEqual(report.data.buckets);
    expect(filtered.data.totalPayables).toBe(10);

    const page = await getAging("?limit=2");
    expect(page.data.payables).toHaveLength(2);
    expect(page.nextCursor).toBeTruthy();
    const next = await getAging(`?limit=2&cursor=${encodeURIComponent(page.nextCursor ?? "")}`);
    expect(next.data.payables).toHaveLength(2);
    expect(next.data.payables[0]?.invoiceNumber).not.toBe(page.data.payables[0]?.invoiceNumber);
  });

  it("narrows the summary by supplier and search, and stays outlet-scoped", async () => {
    const po = await createReceivedPo(fixture.outletAId, fixture.supplierAId);
    await createInvoice(po.id, "FILTER-A-1", "10000.00", dueDate(-10));
    const poA2 = await createReceivedPo(fixture.outletAId, fixture.supplierA2Id);
    await createInvoice(poA2.id, "FILTER-A2-1", "20000.00", dueDate(-10), {
      supplierId: fixture.supplierA2Id,
    });

    const poB = await createReceivedPo(fixture.outletBId, fixture.supplierBId);
    await createInvoice(poB.id, "FILTER-B-1", "30000.00", dueDate(-10), {
      outletId: fixture.outletBId,
      supplierId: fixture.supplierBId,
    });

    const supplierFiltered = await getAging(`?supplierId=${fixture.supplierAId}`);
    expect(supplierFiltered.data.totalPayables).toBe(1);
    expect(supplierFiltered.data.totalOutstanding).toBe("10000.00");
    expect(supplierFiltered.data.payables.map((row) => row.invoiceNumber)).toEqual(["FILTER-A-1"]);

    const searched = await getAging("?q=FILTER-A2");
    expect(searched.data.totalPayables).toBe(1);
    expect(searched.data.payables[0]?.invoiceNumber).toBe("FILTER-A2-1");

    const outletB = await getAging("", fixture.outletBId);
    expect(outletB.data.totalPayables).toBe(1);
    expect(outletB.data.payables[0]?.invoiceNumber).toBe("FILTER-B-1");

    const allA = await getAging();
    expect(allA.data.totalPayables).toBe(2);
    expect(allA.data.payables.map((row) => row.invoiceNumber)).not.toContain("FILTER-B-1");
  });
});
