import ExcelJS from "exceljs";
import type {
  DailySalesData,
  MechanicWorkloadAggregateData,
  MechanicWorkloadData,
  MechanicWorkloadSelfData,
  PayablesAgingConsolidatedData,
  PayablesAgingSingleData,
  ReportRange,
  ReportSlug,
  RevenueData,
  StockMovementReportRow,
  StockOnHandOutletRow,
  VoidLogData,
  WorkloadAggregateRow,
} from "@workshop/contracts";
import type { Actor } from "@workshop/domain";
import { getDb } from "../../db/index";
import { auditEvents } from "../../db/schema";
import { REPORT_EXPORT_ROW_LIMIT, assertExportRowLimit } from "./caps";
import { getDailySalesReport } from "./daily-sales";
import {
  setDateCell,
  setMoneyCell,
  setQuantityCell,
  setTextCell,
  setTimestampCell,
} from "./formula-safe";
import { getMechanicWorkloadReport } from "./mechanic-workload";
import {
  collectAgingPayables,
  countAgingPayables,
  getPayablesAgingReport,
  type AgingPayableRow,
} from "./payables-aging";
import type { ParsedReportRequest } from "./index";
import { getRevenueReport } from "./revenue";
import type { ReportScope } from "./scope";
import {
  collectStockMovementRows,
  collectStockOnHandRows,
  countStockMovementRows,
  countStockOnHandRows,
} from "./stock";
import { getVoidLogReport } from "./void-log";

type CellWriter = (cell: ExcelJS.Cell) => void;

export type ReportExportAudit = {
  report: ReportSlug;
  scope: "outlet" | "consolidated";
  outletIds: string[];
  from?: string;
  to?: string;
  asOf?: string;
  rowCount: number;
};

export type ReportExportResult = {
  buffer: Buffer;
  filename: string;
  rowCount: number;
  audit: ReportExportAudit;
};

function newWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Workshop POS";
  workbook.created = new Date(0);
  return workbook;
}

function textRow(worksheet: ExcelJS.Worksheet, values: unknown[]): ExcelJS.Row {
  const row = worksheet.addRow([]);
  values.forEach((value, index) => setTextCell(row.getCell(index + 1), value));
  return row;
}

function headerRow(worksheet: ExcelJS.Worksheet, values: unknown[]): ExcelJS.Row {
  const row = textRow(worksheet, values);
  row.font = { bold: true };
  return row;
}

function dataRow(worksheet: ExcelJS.Worksheet, writers: CellWriter[]): ExcelJS.Row {
  const row = worksheet.addRow([]);
  writers.forEach((write, index) => write(row.getCell(index + 1)));
  return row;
}

function blankRow(worksheet: ExcelJS.Worksheet): void {
  worksheet.addRow([]);
}

function titleRow(worksheet: ExcelJS.Worksheet, title: string): void {
  const row = textRow(worksheet, [title]);
  row.font = { bold: true, size: 14 };
}

function scopeLabel(scope: ReportScope): string {
  return scope.mode === "consolidated" ? "Konsolidasi" : `Outlet: ${scope.outlets[0]!.code}`;
}

function scopeToken(scope: ReportScope): string {
  if (scope.mode === "consolidated") return "konsolidasi";
  const code = scope.outlets[0]!.code.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 32);
  return code || "outlet";
}

function dailyWorkbook(data: DailySalesData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Penjualan Harian");
  titleRow(worksheet, "Laporan Penjualan Harian");
  textRow(worksheet, [
    `Periode: ${data.range.from} s.d. ${data.range.to} | ${scopeLabel(data.scope)}`,
  ]);
  blankRow(worksheet);
  headerRow(worksheet, [
    "Outlet",
    "Jumlah Transaksi",
    "Jasa",
    "Sparepart",
    "Subtotal",
    "Diskon",
    "Pajak",
    "Total",
    "Dibayar",
    "Sisa",
    "Billed",
    "Varians",
    "Refund",
  ]);

  for (const row of data.rows) {
    dataRow(worksheet, [
      (cell) => setTextCell(cell, row.outlet.code),
      (cell) => {
        cell.value = row.transactionCount;
      },
      (cell) => setMoneyCell(cell, row.labourTotal),
      (cell) => setMoneyCell(cell, row.partsTotal),
      (cell) => setMoneyCell(cell, row.subtotal),
      (cell) => setMoneyCell(cell, row.discount),
      (cell) => setMoneyCell(cell, row.tax),
      (cell) => setMoneyCell(cell, row.total),
      (cell) => setMoneyCell(cell, row.paid),
      (cell) => setMoneyCell(cell, row.outstanding),
      (cell) => setMoneyCell(cell, row.billed),
      (cell) => setMoneyCell(cell, row.variance),
      (cell) => setMoneyCell(cell, row.refunds),
    ]);
  }

  blankRow(worksheet);
  dataRow(worksheet, [
    (cell) => setTextCell(cell, "Total"),
    (cell) => {
      cell.value = data.totals.transactionCount;
    },
    (cell) => setMoneyCell(cell, data.totals.labourTotal),
    (cell) => setMoneyCell(cell, data.totals.partsTotal),
    (cell) => setMoneyCell(cell, data.totals.subtotal),
    (cell) => setMoneyCell(cell, data.totals.discount),
    (cell) => setMoneyCell(cell, data.totals.tax),
    (cell) => setMoneyCell(cell, data.totals.total),
    (cell) => setMoneyCell(cell, data.totals.paid),
    (cell) => setMoneyCell(cell, data.totals.outstanding),
    (cell) => setMoneyCell(cell, data.totals.billed),
    (cell) => setMoneyCell(cell, data.totals.variance),
    (cell) => setMoneyCell(cell, data.totals.refunds),
  ]);

  if (data.void.rows) {
    blankRow(worksheet);
    textRow(worksheet, ["Bagian Void (tidak termasuk penjualan neto)"]);
    headerRow(worksheet, ["Outlet", "Jumlah", "Total", "Refund"]);
    for (const row of data.void.rows) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, row.outlet.code),
        (cell) => {
          cell.value = row.count;
        },
        (cell) => setMoneyCell(cell, row.total),
        (cell) => setMoneyCell(cell, row.refunded),
      ]);
    }
    dataRow(worksheet, [
      (cell) => setTextCell(cell, "Total"),
      (cell) => {
        cell.value = data.void.count;
      },
      (cell) => setMoneyCell(cell, data.void.total),
      (cell) => setMoneyCell(cell, data.void.refunded),
    ]);
  } else {
    blankRow(worksheet);
    textRow(worksheet, [
      `Void (memo, tidak termasuk): ${data.void.count} transaksi, total ${data.void.total}, refund ${data.void.refunded}`,
    ]);
  }
  return workbook;
}

type RevenueTables = {
  methods: RevenueData["totals"]["methods"];
  lineTypes: RevenueData["totals"]["lineTypes"];
};

type RevenueSectionRow = RevenueTables & { outletLabel: string };

function writeRevenueMethods(worksheet: ExcelJS.Worksheet, rows: RevenueSectionRow[]): void {
  for (const row of rows) {
    for (const method of row.methods) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, row.outletLabel),
        (cell) => setTextCell(cell, method.method),
        (cell) => {
          cell.value = method.paymentCount;
        },
        (cell) => setMoneyCell(cell, method.amount),
      ]);
    }
  }
}

function writeRevenueLines(worksheet: ExcelJS.Worksheet, rows: RevenueSectionRow[]): void {
  for (const row of rows) {
    for (const lineType of row.lineTypes) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, row.outletLabel),
        (cell) => setTextCell(cell, lineType.lineType),
        (cell) => {
          cell.value = lineType.lineCount;
        },
        (cell) => setQuantityCell(cell, lineType.quantity),
        (cell) => setMoneyCell(cell, lineType.amount),
      ]);
    }
  }
}

function revenueWorkbook(data: RevenueData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Pendapatan");
  titleRow(worksheet, "Laporan Pendapatan");
  textRow(worksheet, [
    `Periode: ${data.range.from} s.d. ${data.range.to} | ${scopeLabel(data.scope)}`,
  ]);
  blankRow(worksheet);

  const outletRows: RevenueSectionRow[] = data.rows.map((row) => ({
    ...row,
    outletLabel: row.outlet.code,
  }));
  headerRow(worksheet, ["Outlet", "Metode", "Jumlah Pembayaran", "Nominal"]);
  writeRevenueMethods(worksheet, outletRows);
  blankRow(worksheet);
  headerRow(worksheet, ["Outlet", "Tipe Baris", "Jumlah Baris", "Kuantitas", "Nominal"]);
  writeRevenueLines(worksheet, outletRows);
  blankRow(worksheet);
  writeRevenueMethods(worksheet, [{ ...data.totals, outletLabel: "Total" }]);
  blankRow(worksheet);
  writeRevenueLines(worksheet, [{ ...data.totals, outletLabel: "Total" }]);

  const voidBlock = data.void;
  if (voidBlock) {
    blankRow(worksheet);
    textRow(worksheet, ["Bagian Void (tidak termasuk pendapatan neto)"]);
    headerRow(worksheet, ["Outlet", "Metode", "Jumlah Pembayaran", "Nominal"]);
    const voidRows = voidBlock.rows.map((row) => ({
      ...row,
      outletLabel: row.outlet.code,
    }));
    writeRevenueMethods(worksheet, voidRows);
    blankRow(worksheet);
    headerRow(worksheet, ["Outlet", "Tipe Baris", "Jumlah Baris", "Kuantitas", "Nominal"]);
    writeRevenueLines(worksheet, voidRows);
    blankRow(worksheet);
    writeRevenueMethods(worksheet, [{ ...voidBlock.totals, outletLabel: "Total" }]);
    blankRow(worksheet);
    writeRevenueLines(worksheet, [{ ...voidBlock.totals, outletLabel: "Total" }]);
  }
  return workbook;
}

function workloadAggregateWorkbook(data: MechanicWorkloadAggregateData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Beban Mekanik");
  titleRow(worksheet, "Laporan Beban Mekanik");
  textRow(worksheet, [
    `Periode: ${data.range.from} s.d. ${data.range.to} | ${scopeLabel(data.scope)}`,
  ]);
  blankRow(worksheet);
  headerRow(worksheet, ["Outlet", "Mekanik", "Jumlah Baris", "Kuantitas", "Nilai"]);

  const writeRows = (rows: WorkloadAggregateRow[]): void => {
    for (const row of rows) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, row.outlet.code),
        (cell) => setTextCell(cell, row.mechanic?.name ?? "Tanpa mekanik"),
        (cell) => {
          cell.value = row.labourLineCount;
        },
        (cell) => setQuantityCell(cell, row.quantity),
        (cell) => setMoneyCell(cell, row.value),
      ]);
    }
  };

  writeRows(data.rows);
  blankRow(worksheet);
  dataRow(worksheet, [
    (cell) => setTextCell(cell, "Total"),
    (cell) => setTextCell(cell, ""),
    (cell) => {
      cell.value = data.totals.labourLineCount;
    },
    (cell) => setQuantityCell(cell, data.totals.quantity),
    (cell) => setMoneyCell(cell, data.totals.value),
  ]);

  const voidBlock = data.void;
  if (voidBlock) {
    blankRow(worksheet);
    textRow(worksheet, ["Bagian Void (tidak termasuk beban neto)"]);
    headerRow(worksheet, ["Outlet", "Mekanik", "Jumlah Baris", "Kuantitas", "Nilai"]);
    writeRows(voidBlock.rows);
    blankRow(worksheet);
    dataRow(worksheet, [
      (cell) => setTextCell(cell, "Total Void"),
      (cell) => setTextCell(cell, ""),
      (cell) => {
        cell.value = voidBlock.totals.labourLineCount;
      },
      (cell) => setQuantityCell(cell, voidBlock.totals.quantity),
      (cell) => setMoneyCell(cell, voidBlock.totals.value),
    ]);
  }
  return workbook;
}

function workloadSelfWorkbook(data: MechanicWorkloadSelfData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Beban Mekanik");
  titleRow(worksheet, "Laporan Beban Kerja Mekanik");
  textRow(worksheet, [
    `Periode: ${data.range.from} s.d. ${data.range.to} | ${scopeLabel(data.scope)} | Mekanik: ${data.mechanic.name}`,
  ]);
  blankRow(worksheet);
  headerRow(worksheet, ["Invoice", "Tanggal", "Deskripsi", "Kuantitas", "Status"]);
  for (const row of data.rows) {
    dataRow(worksheet, [
      (cell) => setTextCell(cell, row.invoiceNumber),
      (cell) => setTimestampCell(cell, row.transactionDate),
      (cell) => setTextCell(cell, row.description),
      (cell) => setQuantityCell(cell, row.quantity),
      (cell) => setTextCell(cell, row.status === "final" ? "Final" : "Void"),
    ]);
  }
  blankRow(worksheet);
  dataRow(worksheet, [
    (cell) => setTextCell(cell, "Total"),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, ""),
    (cell) => setQuantityCell(cell, data.summary.quantity),
    (cell) => setTextCell(cell, `${data.summary.lineCount} baris`),
  ]);
  return workbook;
}

type StockExportData =
  | { view: "on-hand"; scope: ReportScope; range: ReportRange; rows: StockOnHandOutletRow[] }
  | { view: "movements"; scope: ReportScope; range: ReportRange; rows: StockMovementReportRow[] };

function stockWorkbook(data: StockExportData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Stok");
  const range = data.range;
  titleRow(worksheet, "Laporan Stok");

  if (data.view === "on-hand") {
    textRow(worksheet, [
      `Periode: ${range.from} s.d. ${range.to} | ${scopeLabel(data.scope)} | Stok saat ini`,
    ]);
    blankRow(worksheet);
    headerRow(worksheet, ["Outlet", "SKU", "Nama", "Satuan", "Stok", "Minimum", "Stok Rendah"]);
    for (const row of data.rows) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, row.outlet.code),
        (cell) => setTextCell(cell, row.part.sku),
        (cell) => setTextCell(cell, row.part.name),
        (cell) => setTextCell(cell, row.part.unit),
        (cell) => setQuantityCell(cell, row.quantityOnHand),
        (cell) => setQuantityCell(cell, row.minimumQuantity),
        (cell) => setTextCell(cell, row.lowStock ? "Ya" : "Tidak"),
      ]);
    }
    return workbook;
  }

  textRow(worksheet, [`Periode: ${range.from} s.d. ${range.to} | ${scopeLabel(data.scope)}`]);
  blankRow(worksheet);
  headerRow(worksheet, ["Tanggal", "SKU", "Nama", "Tipe", "Delta", "Harga Satuan", "Referensi"]);
  for (const row of data.rows) {
    dataRow(worksheet, [
      (cell) => setTimestampCell(cell, row.createdAt),
      (cell) => setTextCell(cell, row.part.sku),
      (cell) => setTextCell(cell, row.part.name),
      (cell) => setTextCell(cell, row.type),
      (cell) => setQuantityCell(cell, row.quantityDelta),
      (cell) => setMoneyCell(cell, row.unitCost),
      (cell) => setTextCell(cell, row.referenceType ?? ""),
    ]);
  }
  return workbook;
}

function writeAgingSummary(
  worksheet: ExcelJS.Worksheet,
  rows: { outlet: { code: string }; buckets: PayablesAgingSingleData["buckets"] }[],
  totals: { buckets: PayablesAgingSingleData["buckets"] },
): void {
  headerRow(worksheet, ["Outlet", "Bucket", "Jumlah", "Total", "Sisa"]);
  for (const summary of rows) {
    for (const bucket of summary.buckets) {
      dataRow(worksheet, [
        (cell) => setTextCell(cell, summary.outlet.code),
        (cell) => setTextCell(cell, bucket.bucket),
        (cell) => {
          cell.value = bucket.payableCount;
        },
        (cell) => setMoneyCell(cell, bucket.total),
        (cell) => setMoneyCell(cell, bucket.outstanding),
      ]);
    }
  }
  for (const bucket of totals.buckets) {
    dataRow(worksheet, [
      (cell) => setTextCell(cell, "Total"),
      (cell) => setTextCell(cell, bucket.bucket),
      (cell) => {
        cell.value = bucket.payableCount;
      },
      (cell) => setMoneyCell(cell, bucket.total),
      (cell) => setMoneyCell(cell, bucket.outstanding),
    ]);
  }
}

function agingWorkbook(
  data: PayablesAgingSingleData | PayablesAgingConsolidatedData,
  payables: AgingPayableRow[],
): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Aging Utang");
  titleRow(worksheet, "Laporan Aging Utang");
  textRow(worksheet, [`Per tanggal: ${data.asOf} | ${scopeLabel(data.scope)}`]);
  blankRow(worksheet);
  if ("payables" in data) {
    writeAgingSummary(worksheet, [{ outlet: data.scope.outlets[0]!, buckets: data.buckets }], data);
  } else {
    writeAgingSummary(worksheet, data.outlets, data.totals);
  }
  blankRow(worksheet);
  textRow(worksheet, ["Rincian Utang"]);
  headerRow(worksheet, [
    "Outlet",
    "Invoice",
    "Supplier",
    "Jatuh Tempo",
    "Total",
    "Dibayar",
    "Sisa",
    "Bucket",
    "Hari",
  ]);
  for (const row of payables) {
    dataRow(worksheet, [
      (cell) => setTextCell(cell, row.outlet.code),
      (cell) => setTextCell(cell, row.payable.invoiceNumber),
      (cell) => setTextCell(cell, row.payable.supplier.name),
      (cell) => setDateCell(cell, row.payable.dueDate),
      (cell) => setMoneyCell(cell, row.payable.total),
      (cell) => setMoneyCell(cell, row.payable.paidAmount),
      (cell) => setMoneyCell(cell, row.payable.outstanding),
      (cell) => setTextCell(cell, row.payable.bucket),
      (cell) => {
        cell.value = row.payable.daysOverdue;
      },
    ]);
  }
  return workbook;
}

function voidLogWorkbook(data: VoidLogData): ExcelJS.Workbook {
  const workbook = newWorkbook();
  const worksheet = workbook.addWorksheet("Log Void");
  titleRow(worksheet, "Laporan Log Void");
  textRow(worksheet, [
    `Periode: ${data.range.from} s.d. ${data.range.to} | ${scopeLabel(data.scope)}`,
  ]);
  blankRow(worksheet);
  headerRow(worksheet, [
    "Outlet",
    "Invoice",
    "Tanggal Transaksi",
    "Dibatalkan Pada",
    "Oleh",
    "Alasan",
    "Total",
    "Metode Refund",
    "Referensi Refund",
    "Nominal Refund",
  ]);
  for (const row of data.rows) {
    dataRow(worksheet, [
      (cell) => setTextCell(cell, row.outlet.code),
      (cell) => setTextCell(cell, row.invoiceNumber),
      (cell) => setTimestampCell(cell, row.transactionDate),
      (cell) => setTimestampCell(cell, row.voidedAt),
      (cell) => setTextCell(cell, row.voidedBy.name),
      (cell) => setTextCell(cell, row.reason),
      (cell) => setMoneyCell(cell, row.total),
      (cell) => setTextCell(cell, row.refund?.method ?? ""),
      (cell) => setTextCell(cell, row.refund?.reference ?? ""),
      (cell) => setMoneyCell(cell, row.refund?.amount ?? null),
    ]);
  }
  blankRow(worksheet);
  dataRow(worksheet, [
    (cell) => setTextCell(cell, "Total"),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, `${data.totals.count} transaksi`),
    (cell) => setMoneyCell(cell, data.totals.total),
    (cell) => setTextCell(cell, ""),
    (cell) => setTextCell(cell, ""),
    (cell) => setMoneyCell(cell, data.totals.refunded),
  ]);
  return workbook;
}

async function collectWorkload(
  actor: Actor,
  scope: ReportScope,
  query: Extract<ParsedReportRequest, { slug: "mechanic-workload" }>["query"],
): Promise<MechanicWorkloadData> {
  const rows: MechanicWorkloadAggregateData["rows"] = [];
  const selfRows: MechanicWorkloadSelfData["rows"] = [];
  let aggregate: MechanicWorkloadAggregateData | undefined;
  let self: MechanicWorkloadSelfData | undefined;
  let cursor: string | undefined;
  do {
    const page = await getMechanicWorkloadReport(actor, scope, { ...query, cursor, limit: 100 });
    if (page.data.mode === "aggregate") {
      aggregate ??= page.data;
      rows.push(...page.data.rows);
    } else {
      self ??= page.data;
      selfRows.push(...page.data.rows);
    }
    assertExportRowLimit(rows.length + selfRows.length);
    cursor = page.nextCursor;
  } while (cursor);

  if (aggregate) return { ...aggregate, rows };
  if (self) return { ...self, rows: selfRows };
  throw new Error("Mechanic workload export produced no data");
}

async function buildExport(
  actor: Actor,
  request: ParsedReportRequest,
  scope: ReportScope,
): Promise<ReportExportResult> {
  switch (request.slug) {
    case "daily-sales": {
      const data = await getDailySalesReport(scope, request.query);
      assertExportRowLimit(data.rows.length);
      const workbook = dailyWorkbook(data);
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-daily-sales-${scopeToken(scope)}-${request.query.from}-${request.query.to}.xlsx`,
        rowCount: data.rows.length,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          from: request.query.from,
          to: request.query.to,
          rowCount: data.rows.length,
        },
      };
    }
    case "revenue": {
      const data = await getRevenueReport(scope, request.query);
      const rowCount = data.rows.length * 7;
      assertExportRowLimit(rowCount);
      const workbook = revenueWorkbook(data);
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-revenue-${scopeToken(scope)}-${request.query.from}-${request.query.to}.xlsx`,
        rowCount,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          from: request.query.from,
          to: request.query.to,
          rowCount,
        },
      };
    }
    case "mechanic-workload": {
      const data = await collectWorkload(actor, scope, request.query);
      const rowCount = data.rows.length;
      assertExportRowLimit(rowCount);
      const workbook =
        data.mode === "aggregate" ? workloadAggregateWorkbook(data) : workloadSelfWorkbook(data);
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-mechanic-workload-${scopeToken(scope)}-${request.query.from}-${request.query.to}.xlsx`,
        rowCount,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          from: request.query.from,
          to: request.query.to,
          rowCount,
        },
      };
    }
    case "stock": {
      const dateToken = `${request.query.from}-${request.query.to}`;
      if (request.query.view === "on-hand") {
        const rowCount = await countStockOnHandRows(scope, request.query.lowStock);
        assertExportRowLimit(rowCount);
        const collected = await collectStockOnHandRows(actor, scope, request.query.lowStock);
        const workbook = stockWorkbook({
          view: "on-hand",
          scope,
          range: { from: request.query.from, to: request.query.to, timezone: "Asia/Jakarta" },
          rows: collected.map((item) => item.row),
        });
        return {
          buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
          filename: `workshop-pos-stock-on-hand-${scopeToken(scope)}-${dateToken}.xlsx`,
          rowCount,
          audit: {
            report: request.slug,
            scope: scope.mode,
            outletIds: scope.outlets.map((outlet) => outlet.id),
            from: request.query.from,
            to: request.query.to,
            rowCount,
          },
        };
      }
      const rowCount = await countStockMovementRows(scope, request.query);
      assertExportRowLimit(rowCount);
      const rows = await collectStockMovementRows(actor, scope, request.query);
      const workbook = stockWorkbook({
        view: "movements",
        scope,
        range: { from: request.query.from, to: request.query.to, timezone: "Asia/Jakarta" },
        rows,
      });
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-stock-movements-${scopeToken(scope)}-${dateToken}.xlsx`,
        rowCount,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          from: request.query.from,
          to: request.query.to,
          rowCount,
        },
      };
    }
    case "payables-aging": {
      const report = await getPayablesAgingReport(actor, scope, request.query);
      const preCount = await countAgingPayables(actor, scope, request.query);
      if (preCount !== null) assertExportRowLimit(preCount);
      const payables = await collectAgingPayables(
        actor,
        scope,
        request.query,
        REPORT_EXPORT_ROW_LIMIT,
      );
      assertExportRowLimit(payables.length);
      const workbook = agingWorkbook(report.data, payables);
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-payables-aging-${scopeToken(scope)}-${report.data.asOf}.xlsx`,
        rowCount: payables.length,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          asOf: report.data.asOf,
          rowCount: payables.length,
        },
      };
    }
    case "void-log": {
      const firstPage = await getVoidLogReport(scope, {
        ...request.query,
        cursor: undefined,
        limit: 100,
      });
      const rowCount = firstPage.data.totals.count;
      assertExportRowLimit(rowCount);
      const rows = [...firstPage.data.rows];
      let cursor = firstPage.nextCursor;
      while (cursor) {
        const page = await getVoidLogReport(scope, { ...request.query, cursor, limit: 100 });
        rows.push(...page.data.rows);
        cursor = page.nextCursor;
      }
      const workbook = voidLogWorkbook({ ...firstPage.data, rows });
      return {
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
        filename: `workshop-pos-void-log-${scopeToken(scope)}-${request.query.from}-${request.query.to}.xlsx`,
        rowCount,
        audit: {
          report: request.slug,
          scope: scope.mode,
          outletIds: scope.outlets.map((outlet) => outlet.id),
          from: request.query.from,
          to: request.query.to,
          rowCount,
        },
      };
    }
  }
  throw new Error("Unsupported report export");
}

export async function buildReportExport(
  actor: Actor,
  request: ParsedReportRequest,
  scope: ReportScope,
): Promise<ReportExportResult> {
  return buildExport(actor, request, scope);
}

export async function recordReportExport(actor: Actor, result: ReportExportResult): Promise<void> {
  await getDb()
    .insert(auditEvents)
    .values({
      outletId: result.audit.scope === "outlet" ? (result.audit.outletIds[0] ?? null) : null,
      actorUserId: actor.userId,
      action: "report.export",
      entityType: "report",
      entityId: null,
      metadata: {
        report: result.audit.report,
        scope: result.audit.scope,
        outletIds: result.audit.outletIds,
        ...(result.audit.from ? { from: result.audit.from } : {}),
        ...(result.audit.to ? { to: result.audit.to } : {}),
        ...(result.audit.asOf ? { asOf: result.audit.asOf } : {}),
        rowCount: result.audit.rowCount,
      },
    });
}
