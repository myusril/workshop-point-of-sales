import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { eq, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  apiErrorSchema,
  IMPORT_HEADERS,
  importCommitResponseSchema,
  importPreviewResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import {
  auditEvents,
  customers,
  importJobs,
  inventoryStock,
  parts,
  stockMovements,
  vehicles,
} from "@/server/db/schema";
import { GET as getTemplate } from "@/app/api/v1/imports/template/route";
import { POST as previewRoute } from "@/app/api/v1/outlets/[id]/imports/preview/route";
import { POST as commitRoute } from "@/app/api/v1/outlets/[id]/imports/commit/route";
import { POST as errorReportRoute } from "@/app/api/v1/outlets/[id]/imports/error-report/route";
import { request, routeContext, seedTwoOutlets, uploadRequest, type Fixture } from "./wp2-fixtures";

let fixture: Fixture;

beforeAll(async () => {
  fixture = await seedTwoOutlets();
});

afterAll(async () => {
  await closeDb();
});

type RowData = Record<string, string | number>;

async function buildWorkbook(data: {
  customers?: RowData[];
  vehicles?: RowData[];
  parts?: RowData[];
}): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Petunjuk").getCell(1, 1).value = "Petunjuk impor";
  const sheets = {
    Pelanggan: data.customers ?? [],
    Kendaraan: data.vehicles ?? [],
    Sparepart: data.parts ?? [],
  } as const;
  for (const name of Object.keys(sheets) as (keyof typeof sheets)[]) {
    const worksheet = workbook.addWorksheet(name);
    worksheet.addRow([...IMPORT_HEADERS[name]]);
    for (const row of sheets[name]) {
      worksheet.addRow(IMPORT_HEADERS[name].map((header) => row[header] ?? ""));
    }
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new File([buffer as ArrayBuffer], "impor-uji.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

async function preview(cookie: string, file: File, outletId = fixture.outletAId) {
  return previewRoute(
    uploadRequest(`/api/v1/outlets/${outletId}/imports/preview`, cookie, file),
    routeContext({ id: outletId }),
  );
}

async function commit(cookie: string, file: File, outletId = fixture.outletAId) {
  return commitRoute(
    uploadRequest(`/api/v1/outlets/${outletId}/imports/commit`, cookie, file),
    routeContext({ id: outletId }),
  );
}

async function errorCode(response: Response): Promise<string> {
  return apiErrorSchema.parse(await response.json()).error.code;
}

async function tableCount(table: PgTable): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(table);
  return row?.count ?? 0;
}

const validCustomers: RowData[] = [
  {
    "nama*": "Budi Santoso",
    "telepon*": "+62 812-3456-7890",
    email: "budi@example.com",
    alamat: "Jl. Contoh 1",
  },
  {
    "nama*": "Siti Aminah",
    "telepon*": "0812 9876 5432",
    email: "",
    alamat: "",
  },
];

const validVehicles: RowData[] = [
  {
    "plat_nomor*": "b 1234 abc",
    "telepon_pelanggan*": "081234567890",
    merek: "Toyota",
    model: "Avanza",
    tahun: 2020,
    warna: "Hitam",
    vin: "MHF00000000000001",
    odometer: 12000,
  },
];

const validParts: RowData[] = [
  {
    "sku*": " oli-01 ",
    "nama*": "Oli Mesin 1L",
    "satuan*": "botol",
    "harga_beli*": "65000.00",
    "harga_jual*": "95000.00",
    stok_awal: "5",
    stok_minimum: "2",
  },
];

describe("WP2 import template", () => {
  it("returns the official template with header-only data sheets", async () => {
    const response = await getTemplate(
      request("/api/v1/imports/template", { cookie: fixture.cookies.owner }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("spreadsheetml");
    expect(response.headers.get("content-disposition")).toContain(
      "template-impor-workshop-pos.xlsx",
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await response.arrayBuffer()) as unknown as ArrayBuffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Petunjuk",
      "Pelanggan",
      "Kendaraan",
      "Sparepart",
    ]);
    for (const name of ["Pelanggan", "Kendaraan", "Sparepart"] as const) {
      const worksheet = workbook.getWorksheet(name);
      expect(worksheet?.rowCount).toBe(1);
      const headers = IMPORT_HEADERS[name];
      expect(headers.map((_, index) => worksheet?.getRow(1).getCell(index + 1).value)).toEqual([
        ...headers,
      ]);
    }

    const forbidden = await getTemplate(
      request("/api/v1/imports/template", { cookie: fixture.cookies.desk }),
    );
    expect(forbidden.status).toBe(403);
    expect(await errorCode(forbidden)).toBe("IMPORT_FORBIDDEN");
  });
});

describe("WP2 import preview", () => {
  it("validates without writes and enforces Owner-only parts", async () => {
    const file = await buildWorkbook({
      customers: validCustomers,
      vehicles: validVehicles,
      parts: validParts,
    });
    const ownerPreview = await preview(fixture.cookies.owner, file);
    expect(ownerPreview.status).toBe(200);
    const previewBody = importPreviewResponseSchema.parse(await ownerPreview.json()).data;
    expect(previewBody.file.name).toBe("impor-uji.xlsx");
    expect(previewBody.sheets.map((sheet) => sheet.type)).toEqual([
      "customers",
      "vehicles",
      "parts",
    ]);
    expect(previewBody.sheets.map((sheet) => sheet.totalRows)).toEqual([2, 1, 1]);
    expect(previewBody.sheets.map((sheet) => sheet.createRows)).toEqual([2, 1, 1]);
    expect(previewBody.errors).toEqual([]);
    expect(previewBody.canCommit).toBe(true);

    expect(await tableCount(customers)).toBe(0);
    expect(await tableCount(parts)).toBe(0);
    expect(await tableCount(importJobs)).toBe(0);

    const adminParts = await preview(fixture.cookies.admin, file);
    expect(adminParts.status).toBe(403);
    expect(await errorCode(adminParts)).toBe("PARTS_IMPORT_OWNER_ONLY");

    const adminNoPartsFile = await buildWorkbook({
      customers: validCustomers,
      vehicles: validVehicles,
    });
    const adminPreview = await preview(fixture.cookies.admin, adminNoPartsFile);
    expect(adminPreview.status).toBe(200);

    const crossOutlet = await preview(fixture.cookies.admin, file, fixture.outletBId);
    expect(crossOutlet.status).toBe(404);

    const missingSheet = new ExcelJS.Workbook();
    missingSheet.addWorksheet("Petunjuk").getCell(1, 1).value = "x";
    const missingBuffer = await missingSheet.xlsx.writeBuffer();
    const missingFile = new File([missingBuffer as ArrayBuffer], "missing.xlsx");
    const missing = await preview(fixture.cookies.owner, missingFile);
    expect(missing.status).toBe(422);
    expect(await errorCode(missing)).toBe("IMPORT_SHEET_MISSING");

    const wrongHeader = new ExcelJS.Workbook();
    wrongHeader.addWorksheet("Petunjuk").getCell(1, 1).value = "x";
    for (const name of ["Pelanggan", "Kendaraan", "Sparepart"] as const) {
      const worksheet = wrongHeader.addWorksheet(name);
      worksheet.addRow(
        name === "Pelanggan" ? ["nama", "telepon*", "email", "alamat"] : [...IMPORT_HEADERS[name]],
      );
    }
    const wrongBuffer = await wrongHeader.xlsx.writeBuffer();
    const wrongFile = new File([wrongBuffer as ArrayBuffer], "wrong.xlsx");
    const wrong = await preview(fixture.cookies.owner, wrongFile);
    expect(wrong.status).toBe(422);
    expect(await errorCode(wrong)).toBe("IMPORT_HEADER_INVALID");
  });

  it("reports row errors, in-file duplicates, and unresolved customers", async () => {
    const file = await buildWorkbook({
      customers: [
        { "nama*": "Budi", "telepon*": "0812/3456" },
        { "nama*": "Budi Duplikat", "telepon*": "0812 3456 7890" },
        { "nama*": "Budi Lagi", "telepon*": "081234567890" },
      ],
      vehicles: [
        { "plat_nomor*": "B 1234 ABC", "telepon_pelanggan*": "081200000000" },
        { "plat_nomor*": "B 1234 ABC", "telepon_pelanggan*": "081234567890", tahun: 1800 },
      ],
      parts: [{ "sku*": "", "nama*": "", "satuan*": "", "harga_beli*": "1,000" }],
    });
    const response = await preview(fixture.cookies.owner, file);
    expect(response.status).toBe(200);
    const body = importPreviewResponseSchema.parse(await response.json()).data;
    const codes = body.errors.map((item) => item.code);
    expect(codes).toContain("INVALID_PHONE");
    expect(codes).toContain("DUPLICATE_IN_FILE");
    expect(codes).toContain("CUSTOMER_NOT_FOUND");
    expect(codes).toContain("INVALID_YEAR");
    expect(codes).toContain("REQUIRED");
    expect(codes).toContain("INVALID_MONEY");
    expect(body.canCommit).toBe(false);
    expect(body.totals.errorRows).toBeGreaterThan(0);
    expect(body.errors[0]).not.toHaveProperty("value");
  });
});

describe("WP2 import commit", () => {
  it("commits all sheets atomically, links vehicles, and creates opening stock", async () => {
    const response = await commit(
      fixture.cookies.owner,
      await buildWorkbook({
        customers: validCustomers,
        vehicles: validVehicles,
        parts: validParts,
      }),
    );
    expect(response.status).toBe(200);
    const body = importCommitResponseSchema.parse(await response.json()).data;
    expect(body.jobs.map((job) => job.type)).toEqual(["customers", "vehicles", "parts"]);
    expect(body.jobs.every((job) => job.status === "committed" && job.failedRows === 0)).toBe(true);
    expect(body.totals).toMatchObject({
      createdCustomers: 2,
      createdVehicles: 1,
      createdParts: 1,
      stockRowsCreated: 1,
      skippedRows: 0,
      warnings: 0,
    });

    const [customer] = await getDb()
      .select({
        id: customers.id,
        name: customers.name,
        normalizedPhone: customers.normalizedPhone,
      })
      .from(customers)
      .where(eq(customers.normalizedPhone, "081234567890"));
    expect(customer?.name).toBe("Budi Santoso");

    const [vehicle] = await getDb()
      .select({ customerId: vehicles.customerId, normalizedPlate: vehicles.normalizedPlate })
      .from(vehicles)
      .where(eq(vehicles.normalizedPlate, "B1234ABC"));
    expect(vehicle?.customerId).toBe(customer?.id);

    const [part] = await getDb()
      .select({ id: parts.id, sku: parts.sku, name: parts.name })
      .from(parts)
      .where(eq(parts.sku, "OLI-01"));
    expect(part?.name).toBe("Oli Mesin 1L");

    const [stock] = await getDb()
      .select({
        id: inventoryStock.id,
        quantityOnHand: inventoryStock.quantityOnHand,
        minimumQuantity: inventoryStock.minimumQuantity,
      })
      .from(inventoryStock)
      .where(eq(inventoryStock.partId, part?.id as string));
    expect(stock).toMatchObject({ quantityOnHand: "5.000", minimumQuantity: "2.000" });

    const movements = await getDb()
      .select({
        type: stockMovements.type,
        quantityDelta: stockMovements.quantityDelta,
        referenceType: stockMovements.referenceType,
        referenceId: stockMovements.referenceId,
        note: stockMovements.note,
      })
      .from(stockMovements)
      .where(eq(stockMovements.partId, part?.id as string));
    const partsJob = body.jobs.find((job) => job.type === "parts");
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      type: "opening",
      quantityDelta: "5.000",
      referenceType: "import",
      referenceId: partsJob?.id,
      note: "impor stok awal",
    });

    const jobs = await getDb()
      .select({ type: importJobs.type, totalRows: importJobs.totalRows })
      .from(importJobs);
    expect(jobs).toHaveLength(3);
    expect(jobs.map((job) => job.type).sort()).toEqual(["customers", "parts", "vehicles"]);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.action, "import.commit"))
      .limit(1);
    const serialized = JSON.stringify(audit?.metadata);
    expect(serialized).not.toContain("Budi");
    expect(serialized).not.toContain("0812");
    expect(serialized).not.toContain("B1234ABC");
    expect(serialized).not.toContain("OLI-01");
  });

  it("skips duplicates with warnings, never overwrites, and creates jobs for empty sheets", async () => {
    const duplicates = await commit(
      fixture.cookies.owner,
      await buildWorkbook({
        customers: validCustomers,
        vehicles: validVehicles,
        parts: validParts,
      }),
    );
    expect(duplicates.status).toBe(200);
    const duplicateBody = importCommitResponseSchema.parse(await duplicates.json()).data;
    expect(duplicateBody.totals.createdCustomers).toBe(0);
    expect(duplicateBody.totals.createdVehicles).toBe(0);
    expect(duplicateBody.totals.createdParts).toBe(0);
    expect(duplicateBody.totals.skippedRows).toBe(4);
    expect(duplicateBody.totals.warnings).toBeGreaterThan(0);

    const [customer] = await getDb()
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.normalizedPhone, "081234567890"));
    expect(customer?.name).toBe("Budi Santoso");

    const [part] = await getDb()
      .select({ name: parts.name })
      .from(parts)
      .where(eq(parts.sku, "OLI-01"));
    expect(part?.name).toBe("Oli Mesin 1L");

    const emptySheets = await commit(
      fixture.cookies.owner,
      await buildWorkbook({
        customers: [{ "nama*": "Pelanggan Baru", "telepon*": "0813 1111 2222" }],
      }),
    );
    expect(emptySheets.status).toBe(200);
    const emptyBody = importCommitResponseSchema.parse(await emptySheets.json()).data;
    expect(emptyBody.jobs).toHaveLength(3);
    const byType = new Map(emptyBody.jobs.map((job) => [job.type, job]));
    expect(byType.get("customers")).toMatchObject({ totalRows: 1, succeededRows: 1 });
    expect(byType.get("vehicles")).toMatchObject({ totalRows: 0, succeededRows: 0 });
    expect(byType.get("parts")).toMatchObject({ totalRows: 0, succeededRows: 0 });
  });

  it("rolls back the whole file when any row is invalid and rejects formula cells", async () => {
    const invalid = await buildWorkbook({
      customers: [{ "nama*": "Rusak", "telepon*": "0812/0000" }],
      parts: [
        {
          "sku*": "NEW-01",
          "nama*": "Baru",
          "satuan*": "pcs",
          "harga_beli*": "1.00",
          "harga_jual*": "2.00",
        },
      ],
    });
    const rejected = await commit(fixture.cookies.owner, invalid);
    expect(rejected.status).toBe(422);
    expect(await errorCode(rejected)).toBe("IMPORT_VALIDATION_FAILED");
    const [partCount] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(parts)
      .where(eq(parts.sku, "NEW-01"));
    expect(partCount?.count).toBe(0);

    const formulaWorkbook = new ExcelJS.Workbook();
    formulaWorkbook.addWorksheet("Petunjuk");
    const customersSheet = formulaWorkbook.addWorksheet("Pelanggan");
    customersSheet.addRow([...IMPORT_HEADERS.Pelanggan]);
    customersSheet.addRow(["Formula", { formula: "1+1", result: "081234567890" }, "", ""]);
    const vehiclesSheet = formulaWorkbook.addWorksheet("Kendaraan");
    vehiclesSheet.addRow([...IMPORT_HEADERS.Kendaraan]);
    const partsSheet = formulaWorkbook.addWorksheet("Sparepart");
    partsSheet.addRow([...IMPORT_HEADERS.Sparepart]);
    const formulaBuffer = await formulaWorkbook.xlsx.writeBuffer();
    const formulaFile = new File([formulaBuffer as ArrayBuffer], "formula.xlsx");
    const formulaPreview = await preview(fixture.cookies.owner, formulaFile);
    expect(formulaPreview.status).toBe(200);
    const formulaBody = importPreviewResponseSchema.parse(await formulaPreview.json()).data;
    expect(formulaBody.errors.map((item) => item.code)).toContain("FORMULA_CELL");
    expect(formulaBody.canCommit).toBe(false);
  });
});

describe("WP2 import limits, timing, and error report", () => {
  it("rejects sheets over 5,000 rows and files over 10 MB", async () => {
    const tooMany: RowData[] = Array.from({ length: 5001 }, (_, index) => ({
      "nama*": `Pelanggan ${index}`,
      "telepon*": `0812${String(10_000_000 + index)}`,
    }));
    const overRows = await preview(
      fixture.cookies.owner,
      await buildWorkbook({ customers: tooMany }),
    );
    expect(overRows.status).toBe(422);
    expect(await errorCode(overRows)).toBe("IMPORT_ROW_LIMIT_EXCEEDED");

    const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "besar.xlsx");
    const overSize = await preview(fixture.cookies.owner, oversized);
    expect(overSize.status).toBe(413);
    expect(await errorCode(overSize)).toBe("IMPORT_FILE_TOO_LARGE");
  });

  it("commits 1,000 rows within 30 seconds", async () => {
    const rows: RowData[] = Array.from({ length: 1000 }, (_, index) => ({
      "nama*": `Impor Cepat ${index}`,
      "telepon*": `0815${String(1_000_000 + index)}`,
    }));
    const file = await buildWorkbook({ customers: rows });
    const started = Date.now();
    const response = await commit(fixture.cookies.owner, file);
    const elapsed = Date.now() - started;
    expect(response.status).toBe(200);
    const body = importCommitResponseSchema.parse(await response.json()).data;
    expect(body.totals.createdCustomers).toBe(1000);
    expect(elapsed).toBeLessThan(30_000);
  });

  it("produces a formula-injection-safe error report and a header-only valid report", async () => {
    const file = await buildWorkbook({
      customers: [{ "nama*": "=CMD|' /C calc'!A0", "telepon*": "0812/0000", email: "=1+1" }],
    });
    const report = await errorReportRoute(
      uploadRequest(
        `/api/v1/outlets/${fixture.outletAId}/imports/error-report`,
        fixture.cookies.owner,
        file,
      ),
      routeContext({ id: fixture.outletAId }),
    );
    expect(report.status).toBe(200);
    expect(report.headers.get("content-disposition")).toContain("laporan-impor-workshop-pos.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await report.arrayBuffer()) as unknown as ArrayBuffer);
    const sheet = workbook.getWorksheet("Kesalahan");
    expect(sheet).toBeTruthy();
    let injected = false;
    sheet?.eachRow((row) => {
      const values = row.values as unknown[];
      for (const value of values) {
        if (typeof value === "string" && value.startsWith("'=")) injected = true;
      }
    });
    expect(injected).toBe(true);

    const cleanReport = await errorReportRoute(
      uploadRequest(
        `/api/v1/outlets/${fixture.outletAId}/imports/error-report`,
        fixture.cookies.owner,
        await buildWorkbook({ customers: [{ "nama*": "Aman", "telepon*": "0813 9999 8888" }] }),
      ),
      routeContext({ id: fixture.outletAId }),
    );
    const cleanWorkbook = new ExcelJS.Workbook();
    await cleanWorkbook.xlsx.load((await cleanReport.arrayBuffer()) as unknown as ArrayBuffer);
    expect(cleanWorkbook.getWorksheet("Kesalahan")?.rowCount).toBe(1);
  });
});
