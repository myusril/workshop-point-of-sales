import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  dailySalesResponseSchema,
  type DailySalesResponse,
  mechanicWorkloadResponseSchema,
  payablesAgingReportResponseSchema,
  revenueResponseSchema,
  stockReportResponseSchema,
  voidLogResponseSchema,
  type DailyMetrics,
  type MechanicWorkloadAggregateData,
} from "@workshop/contracts";
import { parseMoney } from "@workshop/domain";
import { GET as reportRoute } from "@/app/api/v1/reports/[report]/route";
import { getAgingReport } from "@/server/services/aging";
import { listStockPage } from "@/server/services/stock";
import { closeDb, getDb } from "@/server/db";
import { mechanics } from "@/server/db/schema";
import {
  jakartaDayOffset,
  reportContext,
  seedWp5,
  wp5Request,
  type Wp5Fixture,
} from "./wp5-fixtures";

let fx: Wp5Fixture;

beforeEach(async () => {
  fx = await seedWp5();
});

afterAll(async () => {
  await closeDb();
});

function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

async function getJson(
  slug: string,
  values: Record<string, string | number | boolean | undefined>,
  cookie: string,
) {
  const response = await reportRoute(
    wp5Request(`/api/v1/reports/${slug}?${queryString(values)}`, { cookie }),
    reportContext(slug),
  );
  return { response, body: await response.json() };
}

function sumMetrics(rows: DailyMetrics[]) {
  const reduce = (pick: (row: DailyMetrics) => string) =>
    rows.reduce((sum, row) => sum + parseMoney(pick(row)), 0n);
  return {
    labourTotal: reduce((row) => row.labourTotal),
    partsTotal: reduce((row) => row.partsTotal),
    subtotal: reduce((row) => row.subtotal),
    total: reduce((row) => row.total),
    paid: reduce((row) => row.paid),
    outstanding: reduce((row) => row.outstanding),
    refunds: reduce((row) => row.refunds),
  };
}

describe("daily sales", () => {
  it("reconciles exactly and separates voids", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const first = await getJson("daily-sales", base, fx.cookies.owner);
    expect(first.response.status).toBe(200);
    const data = dailySalesResponseSchema.parse(first.body).data;

    expect(data.rows).toHaveLength(1);
    expect(data.rows[0]).toMatchObject({
      transactionCount: 9,
      labourTotal: "1050000.00",
      partsTotal: "700000.00",
      subtotal: "1750000.00",
      total: "1893000.00",
      paid: "1704400.00",
      outstanding: "188600.00",
      billed: "1893000.00",
      variance: "0.00",
      refunds: "105450.00",
    });
    expect(parseMoney(data.rows[0]!.billed)).toBe(
      parseMoney(data.rows[0]!.paid) + parseMoney(data.rows[0]!.outstanding),
    );
    expect(data.void).toMatchObject({
      count: 2,
      total: "172050.00",
      refunded: "105450.00",
      rows: null,
    });

    const withVoid = await getJson(
      "daily-sales",
      { ...base, includeVoid: "true" },
      fx.cookies.owner,
    );
    const voided = dailySalesResponseSchema.parse(withVoid.body).data;
    expect(voided.rows).toEqual(data.rows);
    expect(voided.totals).toEqual(data.totals);
    expect(voided.void.rows).toEqual([
      {
        outlet: expect.objectContaining({ id: fx.outletAId }),
        count: 2,
        total: "172050.00",
        refunded: "105450.00",
      },
    ]);
  });

  it("consolidates exact per-outlet sums for the Owner", async () => {
    const { body } = await getJson(
      "daily-sales",
      { outletId: "all", from: fx.range.from, to: fx.range.to },
      fx.cookies.owner,
    );
    const data = dailySalesResponseSchema.parse(body).data;
    expect(data.scope.mode).toBe("consolidated");
    expect(data.rows.map((row) => row.outlet.code)).toEqual(["TST-A", "TST-B"]);
    expect(data.totals).toMatchObject({
      transactionCount: 11,
      total: "2231550.00",
      paid: "1943050.00",
      outstanding: "288500.00",
      billed: "2231550.00",
      variance: "0.00",
      refunds: "271950.00",
    });
    const summed = sumMetrics(data.rows);
    expect(summed.total).toBe(parseMoney(data.totals.total));
    expect(summed.paid).toBe(parseMoney(data.totals.paid));
    expect(summed.outstanding).toBe(parseMoney(data.totals.outstanding));
    expect(summed.labourTotal + summed.partsTotal).toBe(parseMoney(data.totals.subtotal));
  });

  it("enforces RBAC, request validation, and the 366-day cap", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    expect((await getJson("daily-sales", base, fx.cookies.admin)).response.status).toBe(200);
    expect((await getJson("daily-sales", base, fx.cookies.desk)).response.status).toBe(200);

    const otherOutlet = await getJson(
      "daily-sales",
      { ...base, outletId: fx.outletBId },
      fx.cookies.admin,
    );
    expect(otherOutlet.response.status).toBe(404);
    expect(otherOutlet.body.error.code).toBe("OUTLET_NOT_FOUND");

    const consolidated = await getJson(
      "daily-sales",
      { ...base, outletId: "all" },
      fx.cookies.admin,
    );
    expect(consolidated.response.status).toBe(403);
    expect(consolidated.body.error.code).toBe("REPORT_CONSOLIDATED_FORBIDDEN");

    expect((await getJson("daily-sales", base, fx.cookies.mechanic)).response.status).toBe(403);
    expect(
      (await getJson("revenue", { ...base, from: fx.range.from, to: fx.range.to }, fx.cookies.desk))
        .response.status,
    ).toBe(403);

    const missing = await getJson(
      "daily-sales",
      { from: base.from, to: base.to },
      fx.cookies.owner,
    );
    expect(missing.response.status).toBe(422);
    expect(
      (await getJson("daily-sales", { ...base, from: "2026-02-30" }, fx.cookies.owner)).response
        .status,
    ).toBe(422);
    expect(
      (await getJson("daily-sales", { ...base, from: base.to, to: base.from }, fx.cookies.owner))
        .response.status,
    ).toBe(422);
    expect(
      (await getJson("daily-sales", { ...base, unexpected: "1" }, fx.cookies.owner)).response
        .status,
    ).toBe(422);
    expect(
      (await getJson("daily-sales", { ...base, outletId: "not-a-uuid" }, fx.cookies.owner)).response
        .status,
    ).toBe(404);

    expect(
      (
        await getJson(
          "daily-sales",
          { outletId: fx.outletAId, from: "2026-01-01", to: "2027-01-01" },
          fx.cookies.owner,
        )
      ).response.status,
    ).toBe(200);
    const tooLarge = await getJson(
      "daily-sales",
      { outletId: fx.outletAId, from: "2026-01-01", to: "2027-01-02" },
      fx.cookies.owner,
    );
    expect(tooLarge.response.status).toBe(422);
    expect(tooLarge.body.error.code).toBe("REPORT_RANGE_TOO_LARGE");

    const unknown = await reportRoute(
      wp5Request(`/api/v1/reports/profit?${queryString(base)}`, { cookie: fx.cookies.owner }),
      reportContext("profit"),
    );
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).error.code).toBe("REPORT_NOT_FOUND");
  });

  it("sends no-store on JSON reports", async () => {
    const { response } = await getJson(
      "daily-sales",
      { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to },
      fx.cookies.owner,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("revenue", () => {
  it("matches daily payment and line totals and isolates refunds", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const { body } = await getJson("revenue", base, fx.cookies.owner);
    const data = revenueResponseSchema.parse(body).data;
    expect(data.rows[0]!.methods).toHaveLength(5);
    expect(data.rows[0]!.lineTypes).toHaveLength(2);
    expect(data.totals.methods.map((row) => row.method)).toEqual([
      "cash",
      "transfer",
      "qris",
      "debit",
      "credit",
    ]);
    expect(data.totals.methods).toMatchObject([
      { method: "cash", amount: "805500.00", paymentCount: 3 },
      { method: "transfer", amount: "321600.00", paymentCount: 2 },
      { method: "qris", amount: "188800.00", paymentCount: 2 },
      { method: "debit", amount: "277500.00", paymentCount: 1 },
      { method: "credit", amount: "111000.00", paymentCount: 1 },
    ]);
    expect(data.totals.paymentTotal).toBe("1704400.00");
    expect(data.totals.lineTotal).toBe("1750000.00");
    expect(data.totals.lineTypes).toMatchObject([
      { lineType: "labour", amount: "1050000.00" },
      { lineType: "part", amount: "700000.00" },
    ]);
    expect(data.void).toBeNull();

    const withVoid = revenueResponseSchema.parse(
      (await getJson("revenue", { ...base, includeVoid: "true" }, fx.cookies.owner)).body,
    ).data;
    expect(withVoid.rows).toEqual(data.rows);
    expect(withVoid.totals).toEqual(data.totals);
    expect(withVoid.void?.totals.methods).toHaveLength(5);
    expect(withVoid.void?.totals.methods.find((row) => row.method === "cash")).toMatchObject({
      amount: "105450.00",
      paymentCount: 1,
    });
    expect(withVoid.void?.totals.methods.find((row) => row.method === "transfer")).toMatchObject({
      amount: "0.00",
      paymentCount: 0,
    });
    expect(withVoid.void?.totals.lineTypes).toHaveLength(2);
    expect(withVoid.void?.totals.lineTypes.find((row) => row.lineType === "labour")?.amount).toBe(
      "60000.00",
    );
    expect(withVoid.void?.totals.lineTypes.find((row) => row.lineType === "part")?.amount).toBe(
      "95000.00",
    );
  });

  it("consolidates revenue to the daily sales totals", async () => {
    const { body } = await getJson(
      "revenue",
      { outletId: "all", from: fx.range.from, to: fx.range.to },
      fx.cookies.owner,
    );
    const data = revenueResponseSchema.parse(body).data;
    expect(data.rows).toHaveLength(2);
    expect(data.totals.paymentTotal).toBe("1943050.00");
    expect(data.totals.lineTotal).toBe("2055000.00");
    expect(data.totals.methods.find((row) => row.method === "qris")?.amount).toBe("427450.00");
  });
});

describe("mechanic workload", () => {
  function aggregate(body: unknown): MechanicWorkloadAggregateData {
    const parsed = mechanicWorkloadResponseSchema.parse(body);
    if (parsed.data.mode !== "aggregate") throw new Error("Expected aggregate workload");
    return parsed.data;
  }

  it("groups assigned and unassigned labour for Owner/Admin", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const { body } = await getJson("mechanic-workload", base, fx.cookies.owner);
    const data = aggregate(body);
    expect(data.rows).toHaveLength(3);
    const unassigned = data.rows.find((row) => row.mechanic === null);
    expect(unassigned).toMatchObject({ labourLineCount: 2, quantity: "2", value: "250000.00" });
    expect(data.rows.find((row) => row.mechanic?.id === fx.mechanicAId)).toMatchObject({
      labourLineCount: 3,
      quantity: "4",
      value: "630000.00",
    });
    expect(data.rows.find((row) => row.mechanic?.id === fx.mechanicA2Id)).toMatchObject({
      labourLineCount: 2,
      quantity: "2",
      value: "170000.00",
    });
    expect(data.totals).toMatchObject({ labourLineCount: 7, quantity: "8", value: "1050000.00" });
    expect(data.void).toBeNull();

    const withVoid = aggregate(
      (await getJson("mechanic-workload", { ...base, includeVoid: "true" }, fx.cookies.owner)).body,
    );
    expect(withVoid.rows).toEqual(data.rows);
    expect(withVoid.totals).toEqual(data.totals);
    expect(withVoid.void?.rows).toEqual([
      expect.objectContaining({ labourLineCount: 1, quantity: "1", value: "60000.00" }),
    ]);
    expect(withVoid.void?.totals).toMatchObject({
      labourLineCount: 1,
      quantity: "1",
      value: "60000.00",
    });
  });

  it("walks two cross-outlet pages without skipping or duplicating, including NIL groups", async () => {
    const base = { outletId: "all", from: fx.range.from, to: fx.range.to, limit: 1 };
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const { body } = await getJson("mechanic-workload", { ...base, cursor }, fx.cookies.owner);
      const parsed = mechanicWorkloadResponseSchema.parse(body);
      const data = aggregate({
        data: parsed.data,
        ...(parsed.nextCursor ? { nextCursor: parsed.nextCursor } : {}),
      });
      expect(data.rows).toHaveLength(1);
      const row = data.rows[0]!;
      seen.push(`${row.outlet.code}/${row.mechanic?.id ?? "NIL"}`);
      cursor = parsed.nextCursor;
      pages += 1;
    } while (cursor);

    expect(pages).toBe(5);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toContain("TST-A/NIL");
    expect(seen).toContain("TST-B/NIL");
    expect(seen.filter((key) => key.endsWith("/NIL"))).toHaveLength(2);
  });

  it("redacts value and other mechanics from the mechanic self-view", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const { body } = await getJson("mechanic-workload", base, fx.cookies.mechanic);
    const parsed = mechanicWorkloadResponseSchema.parse(body);
    if (parsed.data.mode !== "self") throw new Error("Expected self workload");
    expect(parsed.data.mechanic.id).toBe(fx.mechanicAId);
    expect(parsed.data.rows).toHaveLength(3);
    expect(parsed.data.summary).toMatchObject({ lineCount: 3, quantity: "4" });
    expect(parsed.data.rows.every((row) => !("value" in row))).toBe(true);
    expect(JSON.stringify(parsed.data)).not.toMatch(/"value"|"paid"|"total"|"discount"/);

    const withVoid = mechanicWorkloadResponseSchema.parse(
      (await getJson("mechanic-workload", { ...base, includeVoid: "true" }, fx.cookies.mechanic))
        .body,
    );
    if (withVoid.data.mode !== "self") throw new Error("Expected self workload");
    expect(withVoid.data.rows).toHaveLength(4);
    expect(withVoid.data.rows.filter((row) => row.status === "void")).toHaveLength(1);
    expect(withVoid.data.summary).toMatchObject({ lineCount: 4, quantity: "5" });

    const other = await getJson(
      "mechanic-workload",
      { ...base, mechanicId: fx.mechanicBId },
      fx.cookies.mechanic,
    );
    expect(other.response.status).toBe(404);
    expect(other.body.error.code).toBe("MECHANIC_NOT_FOUND");
  });

  it("paginates mechanic self rows without repeating lines", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to, limit: 1 };
    const invoices: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const { body } = await getJson("mechanic-workload", { ...base, cursor }, fx.cookies.mechanic);
      const parsed = mechanicWorkloadResponseSchema.parse(body);
      if (parsed.data.mode !== "self") throw new Error("Expected self workload");
      expect(parsed.data.rows).toHaveLength(1);
      invoices.push(parsed.data.rows[0]!.invoiceNumber);
      cursor = parsed.nextCursor;
      pages += 1;
    } while (cursor);

    expect(pages).toBe(3);
    expect(new Set(invoices).size).toBe(3);
    expect(invoices).toEqual(["INV/WP5/A/0001", "INV/WP5/A/0004", "INV/WP5/A/0008"]);
  });

  it("rejects ambiguous mechanic profiles and unknown filters", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const unknown = await getJson(
      "mechanic-workload",
      { ...base, mechanicId: "00000000-0000-4000-8000-000000009999" },
      fx.cookies.owner,
    );
    expect(unknown.response.status).toBe(404);
    expect(unknown.body.error.code).toBe("MECHANIC_NOT_FOUND");

    await getDb().insert(mechanics).values({
      outletId: fx.outletAId,
      userId: fx.mechanicUserId,
      name: "Mekanik Duplikat",
      phone: "0800-0000-0199",
    });
    const ambiguous = await getJson("mechanic-workload", base, fx.cookies.mechanic);
    expect(ambiguous.response.status).toBe(409);
    expect(ambiguous.body.error.code).toBe("MECHANIC_PROFILE_AMBIGUOUS");
    expect(ambiguous.body.error.details).toEqual({ count: 2 });
  });
});

describe("stock report", () => {
  it("matches the WP2 on-hand read model without mutating stock", async () => {
    const before = await getDb().execute(sql`
      select (select count(*)::int from inventory_stock) as stock,
             (select count(*)::int from stock_movements) as movements
    `);
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const { body } = await getJson("stock", base, fx.cookies.owner);
    const data = stockReportResponseSchema.parse(body).data;
    if (data.view !== "on-hand" || data.mode !== "outlet") throw new Error("Expected outlet stock");

    expect(data.summary).toEqual({ partCount: 5, lowStockCount: 1 });
    expect(data.rows).toHaveLength(5);
    expect(data.rows.find((row) => row.part.id === fx.partOilId)?.quantityOnHand).toBe("8.000");

    const page = await listStockPage(
      { userId: fx.ownerId, isOwner: true, memberships: [] },
      fx.outletAId,
      { limit: 100, lowStock: false },
    );
    expect(data.rows.map((row) => [row.part.id, row.quantityOnHand, row.lowStock])).toEqual(
      page.data.map((row) => [row.part.id, row.quantityOnHand, row.lowStock]),
    );

    const after = await getDb().execute(sql`
      select (select count(*)::int from inventory_stock) as stock,
             (select count(*)::int from stock_movements) as movements
    `);
    expect(after.rows).toEqual(before.rows);
  });

  it("filters low stock, movements, and consolidated summaries", async () => {
    const base = { outletId: fx.outletAId, from: fx.range.from, to: fx.range.to };
    const low = stockReportResponseSchema.parse(
      (await getJson("stock", { ...base, lowStock: "true" }, fx.cookies.owner)).body,
    ).data;
    if (low.view !== "on-hand" || low.mode !== "outlet") throw new Error("Expected on-hand");
    expect(low.summary).toEqual({ partCount: 1, lowStockCount: 1 });
    expect(low.rows.map((row) => row.part.sku)).toEqual(["WP3-FLT"]);

    const movements = stockReportResponseSchema.parse(
      (
        await getJson(
          "stock",
          { ...base, view: "movements", partId: fx.partOilId },
          fx.cookies.owner,
        )
      ).body,
    ).data;
    if (movements.view !== "movements") throw new Error("Expected movements");
    expect(movements.rows.length).toBeGreaterThanOrEqual(4);
    expect(movements.rows.every((row) => row.part.id === fx.partOilId)).toBe(true);
    expect(movements.rows[0]!.createdAt >= movements.rows.at(-1)!.createdAt).toBe(true);

    const consolidated = stockReportResponseSchema.parse(
      (
        await getJson(
          "stock",
          { outletId: "all", from: fx.range.from, to: fx.range.to },
          fx.cookies.owner,
        )
      ).body,
    ).data;
    expect(consolidated.mode).toBe("consolidated");
    expect("rows" in consolidated).toBe(false);
    if (consolidated.mode !== "consolidated") throw new Error("Expected consolidated");
    expect(consolidated.totals).toEqual({ partCount: 10, lowStockCount: 2 });
    expect(consolidated.outlets).toHaveLength(2);

    const rejected = await getJson(
      "stock",
      { outletId: "all", from: fx.range.from, to: fx.range.to, view: "movements" },
      fx.cookies.owner,
    );
    expect(rejected.response.status).toBe(422);
    expect(rejected.body.error.code).toBe("REPORT_CONSOLIDATED_VIEW_UNSUPPORTED");

    expect(
      (await getJson("stock", { ...base, partId: fx.partOilId, view: "on-hand" }, fx.cookies.owner))
        .response.status,
    ).toBe(422);
    expect((await getJson("stock", base, fx.cookies.desk)).response.status).toBe(403);
  });
});

describe("payables aging", () => {
  it("reuses the WP4 aging read model and excludes paid/void payables", async () => {
    const { body } = await getJson("payables-aging", { outletId: fx.outletAId }, fx.cookies.owner);
    const data = payablesAgingReportResponseSchema.parse(body).data;
    if (!("payables" in data)) throw new Error("Expected single-outlet aging");

    const direct = await getAgingReport(
      { userId: fx.ownerId, isOwner: true, memberships: [] },
      fx.outletAId,
      { limit: 100, bucket: "all" },
    );
    expect(data.asOf).toBe(jakartaDayOffset(0));
    expect(data.totalPayables).toBe(direct.data.totalPayables);
    expect(data.totalOutstanding).toBe(direct.data.totalOutstanding);
    expect(data.buckets).toEqual(direct.data.buckets);
    expect(data.payables).toEqual(direct.data.payables);
    expect(data.totalPayables).toBe(5);
    expect(data.totalOutstanding).toBe("1350000.00");
    expect(data.payables.map((payable) => payable.invoiceNumber)).not.toContain("SUP/WP5/A/PAID");
    expect(data.payables.map((payable) => payable.invoiceNumber)).not.toContain("SUP/WP5/A/VOID");
  });

  it("sums consolidations from outlet buckets only", async () => {
    const { body } = await getJson("payables-aging", { outletId: "all" }, fx.cookies.owner);
    const data = payablesAgingReportResponseSchema.parse(body).data;
    if (!("outlets" in data)) throw new Error("Expected consolidated aging");
    expect(data.outlets).toHaveLength(2);
    expect(data.outlets.map((row) => row.outlet.code)).toEqual(["TST-A", "TST-B"]);
    expect(data.totals.totalPayables).toBe(7);
    expect(data.totals.totalOutstanding).toBe("1700000.00");
    expect(data.totals.buckets).toMatchObject([
      { bucket: "current", outstanding: "250000.00" },
      { bucket: "overdue_1_30", outstanding: "350000.00" },
      { bucket: "overdue_31_60", outstanding: "300000.00" },
      { bucket: "overdue_61_90", outstanding: "300000.00" },
      { bucket: "overdue_90_plus", outstanding: "500000.00" },
    ]);
    expect(
      (await getJson("payables-aging", { outletId: "all" }, fx.cookies.admin)).response.status,
    ).toBe(403);
    expect(
      (await getJson("payables-aging", { outletId: fx.outletAId }, fx.cookies.desk)).response
        .status,
    ).toBe(403);
  });
});

describe("void log", () => {
  it("filters voided_at, carries actor/reason/refund, and stays out of revenue", async () => {
    const today = await getJson(
      "void-log",
      { outletId: "all", from: fx.today, to: fx.today },
      fx.cookies.owner,
    );
    const todayData = voidLogResponseSchema.parse(today.body).data;
    expect(todayData.rows).toHaveLength(2);
    expect(todayData.totals).toEqual({
      count: 2,
      total: "271950.00",
      refunded: "271950.00",
    });
    const cashVoid = todayData.rows.find((row) => row.invoiceNumber === "INV/WP5/A/0010");
    expect(cashVoid).toMatchObject({
      voidedBy: { id: fx.adminUserId, name: "Test Admin" },
      reason: "@SUM(A1:A2) pembatalan sintetis",
      total: "105450.00",
      refund: { method: "cash", reference: " -1+1", amount: "105450.00" },
    });

    const twoDays = voidLogResponseSchema.parse(
      (
        await getJson(
          "void-log",
          { outletId: "all", from: fx.yesterday, to: fx.today },
          fx.cookies.owner,
        )
      ).body,
    ).data;
    expect(twoDays.rows).toHaveLength(3);
    expect(twoDays.totals).toEqual({ count: 3, total: "338550.00", refunded: "271950.00" });
    expect(twoDays.rows.find((row) => row.invoiceNumber === "INV/WP5/A/0011")?.refund).toBeNull();

    expect(
      (
        await getJson(
          "void-log",
          { outletId: fx.outletAId, from: fx.today, to: fx.today },
          fx.cookies.desk,
        )
      ).response.status,
    ).toBe(403);
    expect(
      (
        await getJson(
          "void-log",
          { outletId: fx.outletAId, from: fx.today, to: fx.today },
          fx.cookies.mechanic,
        )
      ).response.status,
    ).toBe(403);
  });
});

describe("daily sales performance", () => {
  it("serves a 10k-transaction cohort within the report budget", async () => {
    await getDb().execute(sql`
      insert into service_transactions
        (outlet_id, customer_id, vehicle_id, invoice_number, status, payment_status,
         subtotal, discount_amount, tax_rate, tax_inclusive, tax_amount, total,
         created_by, created_at)
      select
        ${fx.outletBId}::uuid, ${fx.customerB1Id}::uuid, ${fx.vehicleB1Id}::uuid,
        'PERF/' || n, 'final', 'unpaid', '100.00', '0.00', '0.00', false, '0.00', '100.00',
        ${fx.ownerId}::uuid, ${fx.range.from}::timestamptz + (n || ' seconds')::interval
      from generate_series(1, 10000) as n
    `);

    let data: DailySalesResponse["data"] | undefined;
    const durations: number[] = [];
    for (let run = 0; run < 20; run += 1) {
      const started = performance.now();
      const { body } = await getJson(
        "daily-sales",
        { outletId: fx.outletBId, from: fx.range.from, to: fx.range.to },
        fx.cookies.owner,
      );
      durations.push(performance.now() - started);
      if (run === 0) data = dailySalesResponseSchema.parse(body).data;
    }
    const sorted = [...durations].sort((left, right) => left - right);
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!;
    expect(data?.totals.transactionCount).toBe(10002);
    expect(data?.totals.variance).toBe("0.00");
    expect(p95).toBeLessThanOrEqual(1000);
  });
});
