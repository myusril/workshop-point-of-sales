import { afterAll, beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { desc, eq, sql } from "drizzle-orm";
import { GET as exportRoute } from "@/app/api/v1/reports/[report]/export.xlsx/route";
import { closeDb, getDb } from "@/server/db";
import { auditEvents } from "@/server/db/schema";
import {
  insertStockMovementRows,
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

async function download(
  slug: string,
  values: Record<string, string | number | boolean | undefined>,
  cookie: string,
) {
  const response = await exportRoute(
    wp5Request(`/api/v1/reports/${slug}/export.xlsx?${queryString(values)}`, { cookie }),
    reportContext(slug),
  );
  const buffer = response.ok ? Buffer.from(await response.arrayBuffer()) : Buffer.alloc(0);
  return { response, buffer };
}

async function readWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook;
}

async function latestAudit() {
  const [row] = await getDb()
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.action, "report.export"))
    .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
    .limit(1);
  return row;
}

async function auditCount(): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(auditEvents)
    .where(eq(auditEvents.action, "report.export"));
  return row?.count ?? 0;
}

const base = () => ({
  outletId: fx.outletAId,
  from: fx.range.from,
  to: fx.range.to,
});

describe("report exports", () => {
  it("produces six valid workbooks with frozen sheet names and no-store headers", async () => {
    const cases = [
      { slug: "daily-sales", sheet: "Penjualan Harian", query: base() },
      { slug: "revenue", sheet: "Pendapatan", query: base() },
      { slug: "mechanic-workload", sheet: "Beban Mekanik", query: base() },
      { slug: "stock", sheet: "Stok", query: { ...base(), view: "on-hand" } },
      { slug: "payables-aging", sheet: "Aging Utang", query: { outletId: fx.outletAId } },
      { slug: "void-log", sheet: "Log Void", query: { ...base(), from: fx.today, to: fx.today } },
    ];

    for (const item of cases) {
      const { response, buffer } = await download(item.slug, item.query, fx.cookies.owner);
      expect(response.status, item.slug).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-disposition")).toMatch(
        /^attachment; filename="workshop-pos-[a-z-]+.*\.xlsx"$/,
      );
      expect(buffer.subarray(0, 2).toString()).toBe("PK");

      const workbook = await readWorkbook(buffer);
      expect(workbook.worksheets).toHaveLength(1);
      const sheet = workbook.worksheets[0]!;
      expect(sheet.name).toBe(item.sheet);
      expect(String(sheet.getRow(1).getCell(1).value)).toContain("Laporan");

      for (const row of sheet.getRows(1, sheet.rowCount) ?? []) {
        row.eachCell((cell) => {
          expect(cell.type, `${item.slug}:${cell.address}`).not.toBe(ExcelJS.ValueType.Formula);
          expect(cell.formula, `${item.slug}:${cell.address}`).toBeUndefined();
        });
      }
    }
  });

  it("keeps formula payloads literal and writes native money/date cells", async () => {
    const stock = await download("stock", { ...base(), view: "on-hand" }, fx.cookies.owner);
    const stockSheet = (await readWorkbook(stock.buffer)).worksheets[0]!;
    let formulaPart: ExcelJS.Cell | undefined;
    let quantityCell: ExcelJS.Cell | undefined;
    stockSheet.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === "string" && cell.value.includes('HYPERLINK("http')) {
          formulaPart = cell;
        }
        if (typeof cell.value === "string" && cell.value === "WP3-OIL") {
          quantityCell = row.getCell(5);
        }
      });
    });
    expect(formulaPart?.value).toMatch(/^'=HYPERLINK/);
    expect(typeof quantityCell?.value).toBe("number");

    const workload = (
      await readWorkbook((await download("mechanic-workload", base(), fx.cookies.owner)).buffer)
    ).worksheets[0]!;
    let mechanicCell: ExcelJS.Cell | undefined;
    workload.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === "string" && cell.value.includes("+cmd Mekanik Dua"))
          mechanicCell = cell;
      });
    });
    expect(String(mechanicCell?.value)).toBe("'+cmd Mekanik Dua");

    const voids = (
      await readWorkbook(
        (
          await download(
            "void-log",
            { ...base(), from: fx.yesterday, to: fx.today },
            fx.cookies.owner,
          )
        ).buffer,
      )
    ).worksheets[0]!;
    let reasonCell: ExcelJS.Cell | undefined;
    let referenceCell: ExcelJS.Cell | undefined;
    let dateCell: ExcelJS.Cell | undefined;
    voids.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === "string" && cell.value.includes("@SUM(A1:A2)")) reasonCell = cell;
        if (typeof cell.value === "string" && cell.value.includes("-1+1")) referenceCell = cell;
      });
      if (!dateCell && row.getCell(3).value instanceof Date) dateCell = row.getCell(3);
    });
    expect(String(reasonCell?.value)).toBe("'@SUM(A1:A2) pembatalan sintetis");
    expect(String(referenceCell?.value)).toBe("' -1+1");
    expect(dateCell?.value).toBeInstanceOf(Date);

    const aging = (
      await readWorkbook(
        (await download("payables-aging", { outletId: fx.outletAId }, fx.cookies.owner)).buffer,
      )
    ).worksheets[0]!;
    let supplierCell: ExcelJS.Cell | undefined;
    aging.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === "string" && cell.value.includes("@SUM Supplier Sintetis A"))
          supplierCell = cell;
      });
    });
    expect(String(supplierCell?.value)).toBe("'@SUM Supplier Sintetis A");

    const daily = (
      await readWorkbook((await download("daily-sales", base(), fx.cookies.owner)).buffer)
    ).worksheets[0]!;
    expect(typeof daily.getRow(5).getCell(3).value).toBe("number");
    expect(daily.getRow(5).getCell(3).value).toBe(1050000);
  });

  it("exports consolidated stock rows and consolidated aging with combined totals", async () => {
    const stock = await download(
      "stock",
      { outletId: "all", from: fx.range.from, to: fx.range.to, view: "on-hand" },
      fx.cookies.owner,
    );
    expect(stock.response.status).toBe(200);
    expect(stock.response.headers.get("content-disposition")).toContain(
      "workshop-pos-stock-on-hand-konsolidasi-",
    );
    const stockSheet = (await readWorkbook(stock.buffer)).worksheets[0]!;
    const stockOutlets = new Set<string>();
    stockSheet.eachRow((row) => {
      const outlet = row.getCell(1).value;
      if (typeof outlet === "string" && outlet.startsWith("TST-")) stockOutlets.add(outlet);
    });
    expect(stockOutlets).toEqual(new Set(["TST-A", "TST-B"]));
    expect(stockSheet.rowCount).toBe(14);
    expect((await latestAudit())?.metadata).toMatchObject({
      report: "stock",
      scope: "consolidated",
      outletIds: [fx.outletAId, fx.outletBId],
      rowCount: 10,
    });
    expect((await latestAudit())?.outletId).toBeNull();

    const aging = await download("payables-aging", { outletId: "all" }, fx.cookies.owner);
    expect(aging.response.status).toBe(200);
    expect(aging.response.headers.get("content-disposition")).toContain(
      "workshop-pos-payables-aging-konsolidasi-",
    );
    const agingSheet = (await readWorkbook(aging.buffer)).worksheets[0]!;
    const agingOutlets = new Set<string>();
    const invoices = new Set<string>();
    let combinedRows = 0;
    agingSheet.eachRow((row) => {
      const outlet = row.getCell(1).value;
      const invoice = row.getCell(2).value;
      if (typeof outlet === "string" && outlet.startsWith("TST-")) {
        agingOutlets.add(outlet);
      }
      if (outlet === "Total") combinedRows += 1;
      if (typeof invoice === "string" && invoice.startsWith("SUP/WP5/")) {
        invoices.add(invoice);
      }
    });
    expect(agingOutlets).toEqual(new Set(["TST-A", "TST-B"]));
    expect(combinedRows).toBe(5);
    expect(invoices.size).toBe(7);
    expect([...invoices].some((invoice) => invoice.startsWith("SUP/WP5/B/"))).toBe(true);
    expect((await latestAudit())?.metadata).toMatchObject({
      report: "payables-aging",
      scope: "consolidated",
      outletIds: [fx.outletAId, fx.outletBId],
      asOf: fx.today,
      rowCount: 7,
    });
    expect((await latestAudit())?.outletId).toBeNull();
  });

  it("audits one minimal report.export row and none for denied or failed requests", async () => {
    const started = await auditCount();
    const { response } = await download("daily-sales", base(), fx.cookies.owner);
    expect(response.status).toBe(200);
    expect(await auditCount()).toBe(started + 1);

    const audit = await latestAudit();
    expect(audit).toMatchObject({
      outletId: fx.outletAId,
      actorUserId: fx.ownerId,
      action: "report.export",
      entityType: "report",
      entityId: null,
      metadata: {
        report: "daily-sales",
        scope: "outlet",
        outletIds: [fx.outletAId],
        from: fx.range.from,
        to: fx.range.to,
        rowCount: 1,
      },
    });
    expect(JSON.stringify(audit?.metadata)).not.toMatch(/pembatalan|SUP\/|INV\//);

    const denied = await download(
      "daily-sales",
      { ...base(), outletId: fx.outletBId },
      fx.cookies.admin,
    );
    expect(denied.response.status).toBe(404);
    expect(await auditCount()).toBe(started + 1);

    const noStore = await download(
      "void-log",
      { ...base(), from: fx.today, to: fx.today },
      fx.cookies.owner,
    );
    expect(noStore.response.status).toBe(200);
    const voidAudit = await latestAudit();
    expect(voidAudit?.metadata).toMatchObject({ report: "void-log", rowCount: 1 });
    expect(JSON.stringify(voidAudit?.metadata)).not.toMatch(/pembatalan|@SUM|@SUM\(/);
  });

  it("enforces the range and row caps before writing an audit row", async () => {
    const started = await auditCount();
    const tooLargeRange = await download(
      "daily-sales",
      { outletId: fx.outletAId, from: "2026-01-01", to: "2027-01-02" },
      fx.cookies.owner,
    );
    expect(tooLargeRange.response.status).toBe(422);
    expect((await tooLargeRange.response.json()).error.code).toBe("REPORT_RANGE_TOO_LARGE");
    expect(await auditCount()).toBe(started);

    await insertStockMovementRows(fx.outletBId, fx.limitPartId, 10_000, fx.ownerId);
    const movementQuery = {
      outletId: fx.outletBId,
      from: fx.range.from,
      to: fx.range.to,
      view: "movements",
      partId: fx.limitPartId,
    };
    const startedAt = performance.now();
    const ok = await download("stock", movementQuery, fx.cookies.owner);
    const elapsed = performance.now() - startedAt;
    expect(ok.response.status).toBe(200);
    expect(elapsed).toBeLessThanOrEqual(5_000);
    const sheet = (await readWorkbook(ok.buffer)).worksheets[0]!;
    expect(sheet.rowCount).toBe(10_004);
    expect((await latestAudit())?.metadata).toMatchObject({
      report: "stock",
      rowCount: 10_000,
    });

    await insertStockMovementRows(fx.outletBId, fx.limitPartId, 1, fx.ownerId);
    const tooMany = await download("stock", movementQuery, fx.cookies.owner);
    expect(tooMany.response.status).toBe(422);
    const tooManyBody = await tooMany.response.json();
    expect(tooManyBody.error.code).toBe("REPORT_EXPORT_TOO_LARGE");
    expect(tooManyBody.error.details).toEqual({ limit: 10000, rowCount: 10001 });
    expect(await auditCount()).toBe(started + 1);
  });

  it("keeps export role and outlet checks identical to the JSON screen", async () => {
    expect((await download("mechanic-workload", base(), fx.cookies.mechanic)).response.status).toBe(
      200,
    );
    expect((await download("stock", base(), fx.cookies.desk)).response.status).toBe(403);
    expect((await download("revenue", base(), fx.cookies.desk)).response.status).toBe(403);
    expect(
      (await download("payables-aging", { outletId: fx.outletAId }, fx.cookies.desk)).response
        .status,
    ).toBe(403);
    expect(
      (await download("daily-sales", { ...base(), outletId: "all" }, fx.cookies.admin)).response
        .status,
    ).toBe(403);
    expect(
      (await download("daily-sales", { ...base(), outletId: fx.outletBId }, fx.cookies.admin))
        .response.status,
    ).toBe(404);
  });
});
