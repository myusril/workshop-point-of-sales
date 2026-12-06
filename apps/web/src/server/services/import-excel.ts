import ExcelJS from "exceljs";
import { z } from "zod";
import {
  IMPORT_HEADERS,
  IMPORT_ISSUE_LIMIT,
  IMPORT_MAX_ROWS_PER_SHEET,
  IMPORT_SHEET_NAMES,
  importSheetTypeMap,
  moneySchema,
  quantitySchema,
  type ImportIssue,
  type ImportIssueCode,
  type ImportJobType,
  type ImportPreviewSheet,
  type ImportSeverity,
  type ImportSheetName,
} from "@workshop/contracts";
import { normalizePhone, normalizePlate, normalizeSku } from "@workshop/domain";
import { ApiError } from "../errors";

export type RawCell = { text: string; formula: boolean };
export type RawRow = { row: number; cells: Record<string, RawCell> };
export type ParsedSheet = { sheet: ImportSheetName; type: ImportJobType; rows: RawRow[] };
export type ParsedWorkbook = { sheets: Record<ImportSheetName, ParsedSheet> };

export type ImportLookups = {
  customerIdsByPhone: Map<string, string>;
  vehicleIdsByPlate: Map<string, string>;
  partsBySku: Map<string, { id: string; stockExists: boolean }>;
};

export type CustomerImportRow = {
  row: number;
  name: string;
  phone: string;
  normalizedPhone: string | null;
  email: string | null;
  address: string | null;
  skip: boolean;
};

export type VehicleImportRow = {
  row: number;
  plateNumber: string;
  normalizedPlate: string | null;
  customerPhone: string | null;
  make: string | null;
  model: string | null;
  modelYear: number | null;
  color: string | null;
  vin: string | null;
  lastOdometer: number | null;
  skip: boolean;
};

export type PartImportRow = {
  row: number;
  sku: string;
  normalizedSku: string | null;
  name: string;
  unit: string;
  costPrice: string;
  sellingPrice: string;
  openingQuantity: string;
  minimumQuantity: string;
  existingPartId: string | null;
  skip: boolean;
};

export type ValidatedImport = {
  existingCustomerIdByPhone: Map<string, string>;
  customers: CustomerImportRow[];
  vehicles: VehicleImportRow[];
  parts: PartImportRow[];
  sheets: ImportPreviewSheet[];
  totals: {
    totalRows: number;
    validRows: number;
    errorRows: number;
    warningRows: number;
    skippedRows: number;
    createRows: number;
  };
  errors: ImportIssue[];
  warnings: ImportIssue[];
  truncated: boolean;
  canCommit: boolean;
};

const MESSAGES: Partial<Record<ImportIssueCode, string>> = {
  REQUIRED: "Wajib diisi",
  INVALID_PHONE: "Nomor telepon tidak valid",
  INVALID_PLATE: "Nomor polisi tidak valid",
  INVALID_SKU: "SKU tidak valid",
  INVALID_EMAIL: "Email tidak valid",
  INVALID_TEXT: "Teks melebihi batas karakter",
  INVALID_YEAR: "Tahun harus bilangan bulat 1900–2100",
  INVALID_ODOMETER: "Odometer harus bilangan bulat 0–10.000.000",
  INVALID_MONEY: "Nominal tidak valid",
  INVALID_QUANTITY: "Kuantitas tidak valid",
  DUPLICATE_IN_FILE: "Duplikat di dalam berkas",
  CUSTOMER_NOT_FOUND: "Pelanggan tidak ditemukan di outlet ini",
  FORMULA_CELL: "Sel formula tidak didukung",
  DUPLICATE_CUSTOMER: "Pelanggan sudah ada; baris dilewati",
  DUPLICATE_VEHICLE: "Kendaraan sudah ada; baris dilewati",
  DUPLICATE_PART: "SKU sudah ada; nama dan harga tidak ditimpa",
  PART_STOCK_EXISTS: "Stok outlet sudah ada; stok dilewati",
  PART_EXISTING_STOCK_CREATED: "Stok awal dibuat untuk SKU yang sudah ada",
};

function issue(
  sheet: ImportSheetName,
  row: number,
  column: string,
  severity: ImportSeverity,
  code: ImportIssueCode,
  value: string,
): ImportIssue {
  return {
    sheet,
    row,
    column,
    severity,
    code,
    message: MESSAGES[code] ?? "Nilai tidak valid",
    ...(value.length === 0 ? {} : { value: value.slice(0, 200) }),
  };
}

function isFormulaValue(value: unknown): boolean {
  return (
    typeof value === "object" && value !== null && ("formula" in value || "sharedFormula" in value)
  );
}

function cellValueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          typeof part === "object" && part !== null && "text" in part ? String(part.text) : "",
        )
        .join("");
    }
    if (typeof record.text === "string") return record.text;
  }
  return "";
}

function readCell(cell: ExcelJS.Cell): RawCell {
  if (isFormulaValue(cell.value)) return { text: "", formula: true };
  return { text: cellValueText(cell.value), formula: false };
}

function assertSheetShape(workbook: ExcelJS.Workbook, sheet: ImportSheetName): ExcelJS.Worksheet {
  const worksheet = workbook.getWorksheet(sheet);
  if (!worksheet) {
    throw new ApiError(422, "IMPORT_SHEET_MISSING", "Sheets wajib tidak ditemukan", { sheet });
  }
  const headerRow = worksheet.getRow(1);
  const actual: string[] = [];
  for (let index = 1; index <= headerRow.cellCount; index += 1) {
    actual.push(readCell(headerRow.getCell(index)).text.trim());
  }
  while (actual.length > 0 && actual[actual.length - 1] === "") actual.pop();
  const expected = [...IMPORT_HEADERS[sheet]];
  if (
    actual.length !== expected.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    throw new ApiError(422, "IMPORT_HEADER_INVALID", "Header sheet tidak sesuai template", {
      sheet,
      expected,
      actual,
    });
  }
  return worksheet;
}

export async function parseWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ApiError(422, "IMPORT_FILE_INVALID", "Berkas bukan workbook .xlsx yang valid");
  }

  const sheets = {} as Record<ImportSheetName, ParsedSheet>;
  for (const sheet of IMPORT_SHEET_NAMES) {
    const worksheet = assertSheetShape(workbook, sheet);
    const headers = IMPORT_HEADERS[sheet];
    const rows: RawRow[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const cells: Record<string, RawCell> = {};
      let nonEmpty = false;
      headers.forEach((header, index) => {
        const cell = readCell(row.getCell(index + 1));
        cells[header] = cell;
        if (cell.formula || cell.text.trim().length > 0) nonEmpty = true;
      });
      if (!nonEmpty) return;
      rows.push({ row: rowNumber, cells });
      if (rows.length > IMPORT_MAX_ROWS_PER_SHEET) {
        throw new ApiError(422, "IMPORT_ROW_LIMIT_EXCEEDED", "Batas baris per sheet terlampaui", {
          sheet,
          limit: IMPORT_MAX_ROWS_PER_SHEET,
        });
      }
    });
    sheets[sheet] = { sheet, type: importSheetTypeMap[sheet], rows };
  }

  const totalRows = IMPORT_SHEET_NAMES.reduce(
    (total, sheet) => total + sheets[sheet].rows.length,
    0,
  );
  if (totalRows === 0) {
    throw new ApiError(422, "IMPORT_EMPTY", "Berkas tidak berisi baris data");
  }
  return { sheets };
}

function rowIssues(
  sheet: ImportSheetName,
  raw: RawRow,
  headers: readonly string[],
): { issues: ImportIssue[]; values: Record<string, string> } {
  const issues: ImportIssue[] = [];
  const values: Record<string, string> = {};
  for (const header of headers) {
    const cell = raw.cells[header];
    if (!cell) continue;
    if (cell.formula) {
      issues.push(issue(sheet, raw.row, header, "error", "FORMULA_CELL", ""));
      values[header] = "";
    } else {
      values[header] = cell.text.trim();
    }
  }
  return { issues, values };
}

function valueOf(values: Record<string, string>, header: string): string {
  return values[header] ?? "";
}

function requireText(
  issues: ImportIssue[],
  sheet: ImportSheetName,
  row: number,
  column: string,
  value: string,
  maxLength: number,
): string | null {
  if (value.length === 0) {
    issues.push(issue(sheet, row, column, "error", "REQUIRED", value));
    return null;
  }
  if (value.length > maxLength) {
    issues.push(issue(sheet, row, column, "error", "INVALID_TEXT", value));
    return null;
  }
  return value;
}

function optionalText(
  issues: ImportIssue[],
  sheet: ImportSheetName,
  row: number,
  column: string,
  value: string,
  maxLength: number,
): string | null {
  if (value.length === 0) return null;
  if (value.length > maxLength) {
    issues.push(issue(sheet, row, column, "error", "INVALID_TEXT", value));
    return null;
  }
  return value;
}

function validateCustomers(
  parsed: ParsedWorkbook,
  lookups: ImportLookups,
): { rows: CustomerImportRow[]; issues: ImportIssue[] } {
  const sheet: ImportSheetName = "Pelanggan";
  const headers = IMPORT_HEADERS[sheet];
  const issues: ImportIssue[] = [];
  const rows: CustomerImportRow[] = [];
  const firstRowByPhone = new Map<string, number>();

  for (const raw of parsed.sheets[sheet].rows) {
    const { issues: cellIssues, values } = rowIssues(sheet, raw, headers);
    issues.push(...cellIssues);

    const name = requireText(issues, sheet, raw.row, "nama*", valueOf(values, "nama*"), 120) ?? "";
    const phoneRaw = valueOf(values, "telepon*");
    const phone = requireText(issues, sheet, raw.row, "telepon*", phoneRaw, 32) ?? "";
    const normalizedPhone = phone ? normalizePhone(phone) : null;
    if (phone && normalizedPhone === null) {
      issues.push(issue(sheet, raw.row, "telepon*", "error", "INVALID_PHONE", phoneRaw));
    }

    const emailRaw = valueOf(values, "email");
    let email: string | null = null;
    if (emailRaw) {
      if (emailRaw.length > 254) {
        issues.push(issue(sheet, raw.row, "email", "error", "INVALID_TEXT", emailRaw));
      } else if (!z.email().safeParse(emailRaw).success) {
        issues.push(issue(sheet, raw.row, "email", "error", "INVALID_EMAIL", emailRaw));
      } else {
        email = emailRaw;
      }
    }
    const address = optionalText(issues, sheet, raw.row, "alamat", valueOf(values, "alamat"), 500);

    if (normalizedPhone) {
      const first = firstRowByPhone.get(normalizedPhone);
      if (first !== undefined) {
        issues.push(issue(sheet, raw.row, "telepon*", "error", "DUPLICATE_IN_FILE", phoneRaw));
      } else {
        firstRowByPhone.set(normalizedPhone, raw.row);
      }
    }

    let skip = false;
    if (normalizedPhone && lookups.customerIdsByPhone.has(normalizedPhone)) {
      issues.push(issue(sheet, raw.row, "telepon*", "warning", "DUPLICATE_CUSTOMER", phoneRaw));
      skip = true;
    }

    rows.push({ row: raw.row, name, phone, normalizedPhone, email, address, skip });
  }
  return { rows, issues };
}

function parseInteger(
  issues: ImportIssue[],
  sheet: ImportSheetName,
  row: number,
  column: string,
  value: string,
  min: number,
  max: number,
  code: ImportIssueCode,
): number | null {
  if (value.length === 0) return null;
  if (!/^\d+$/.test(value)) {
    issues.push(issue(sheet, row, column, "error", code, value));
    return null;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    issues.push(issue(sheet, row, column, "error", code, value));
    return null;
  }
  return parsed;
}

function validateVehicles(
  parsed: ParsedWorkbook,
  lookups: ImportLookups,
  validCustomerPhones: Set<string>,
): { rows: VehicleImportRow[]; issues: ImportIssue[] } {
  const sheet: ImportSheetName = "Kendaraan";
  const headers = IMPORT_HEADERS[sheet];
  const issues: ImportIssue[] = [];
  const rows: VehicleImportRow[] = [];
  const firstRowByPlate = new Map<string, number>();

  for (const raw of parsed.sheets[sheet].rows) {
    const { issues: cellIssues, values } = rowIssues(sheet, raw, headers);
    issues.push(...cellIssues);

    const plateRaw = valueOf(values, "plat_nomor*");
    const plateNumber = requireText(issues, sheet, raw.row, "plat_nomor*", plateRaw, 16) ?? "";
    const normalizedPlate = plateNumber ? normalizePlate(plateNumber) : null;
    if (plateNumber && normalizedPlate === null) {
      issues.push(issue(sheet, raw.row, "plat_nomor*", "error", "INVALID_PLATE", plateRaw));
    }

    const phoneRaw = valueOf(values, "telepon_pelanggan*");
    const customerPhone =
      requireText(issues, sheet, raw.row, "telepon_pelanggan*", phoneRaw, 32) ?? "";
    const normalizedPhone = customerPhone ? normalizePhone(customerPhone) : null;
    if (customerPhone && normalizedPhone === null) {
      issues.push(issue(sheet, raw.row, "telepon_pelanggan*", "error", "INVALID_PHONE", phoneRaw));
    }
    if (
      normalizedPhone &&
      !lookups.customerIdsByPhone.has(normalizedPhone) &&
      !validCustomerPhones.has(normalizedPhone)
    ) {
      issues.push(
        issue(sheet, raw.row, "telepon_pelanggan*", "error", "CUSTOMER_NOT_FOUND", phoneRaw),
      );
    }

    const make = optionalText(issues, sheet, raw.row, "merek", valueOf(values, "merek"), 60);
    const model = optionalText(issues, sheet, raw.row, "model", valueOf(values, "model"), 60);
    const color = optionalText(issues, sheet, raw.row, "warna", valueOf(values, "warna"), 40);
    const vin = optionalText(issues, sheet, raw.row, "vin", valueOf(values, "vin"), 32);
    const modelYear = parseInteger(
      issues,
      sheet,
      raw.row,
      "tahun",
      valueOf(values, "tahun"),
      1900,
      2100,
      "INVALID_YEAR",
    );
    const lastOdometer = parseInteger(
      issues,
      sheet,
      raw.row,
      "odometer",
      valueOf(values, "odometer"),
      0,
      10_000_000,
      "INVALID_ODOMETER",
    );

    if (normalizedPlate) {
      const first = firstRowByPlate.get(normalizedPlate);
      if (first !== undefined) {
        issues.push(issue(sheet, raw.row, "plat_nomor*", "error", "DUPLICATE_IN_FILE", plateRaw));
      } else {
        firstRowByPlate.set(normalizedPlate, raw.row);
      }
    }

    let skip = false;
    if (normalizedPlate && lookups.vehicleIdsByPlate.has(normalizedPlate)) {
      issues.push(issue(sheet, raw.row, "plat_nomor*", "warning", "DUPLICATE_VEHICLE", plateRaw));
      skip = true;
    }

    rows.push({
      row: raw.row,
      plateNumber,
      normalizedPlate,
      customerPhone: normalizedPhone,
      make,
      model,
      modelYear,
      color,
      vin,
      lastOdometer,
      skip,
    });
  }
  return { rows, issues };
}

function validateParts(
  parsed: ParsedWorkbook,
  lookups: ImportLookups,
): { rows: PartImportRow[]; issues: ImportIssue[] } {
  const sheet: ImportSheetName = "Sparepart";
  const headers = IMPORT_HEADERS[sheet];
  const issues: ImportIssue[] = [];
  const rows: PartImportRow[] = [];
  const firstRowBySku = new Map<string, number>();

  for (const raw of parsed.sheets[sheet].rows) {
    const { issues: cellIssues, values } = rowIssues(sheet, raw, headers);
    issues.push(...cellIssues);

    const skuRaw = valueOf(values, "sku*");
    const sku = requireText(issues, sheet, raw.row, "sku*", skuRaw, 64) ?? "";
    const normalizedSku = sku ? normalizeSku(sku) : null;
    if (sku && normalizedSku === null) {
      issues.push(issue(sheet, raw.row, "sku*", "error", "INVALID_SKU", skuRaw));
    }
    const name = requireText(issues, sheet, raw.row, "nama*", valueOf(values, "nama*"), 120) ?? "";
    const unit =
      requireText(issues, sheet, raw.row, "satuan*", valueOf(values, "satuan*"), 16) ?? "";

    const costPrice = valueOf(values, "harga_beli*");
    if (costPrice.length === 0) {
      issues.push(issue(sheet, raw.row, "harga_beli*", "error", "REQUIRED", ""));
    } else if (!moneySchema.safeParse(costPrice).success) {
      issues.push(issue(sheet, raw.row, "harga_beli*", "error", "INVALID_MONEY", costPrice));
    }
    const sellingPrice = valueOf(values, "harga_jual*");
    if (sellingPrice.length === 0) {
      issues.push(issue(sheet, raw.row, "harga_jual*", "error", "REQUIRED", ""));
    } else if (!moneySchema.safeParse(sellingPrice).success) {
      issues.push(issue(sheet, raw.row, "harga_jual*", "error", "INVALID_MONEY", sellingPrice));
    }

    let openingQuantity = "0";
    const openingRaw = valueOf(values, "stok_awal");
    if (openingRaw.length > 0) {
      if (!quantitySchema.safeParse(openingRaw).success) {
        issues.push(issue(sheet, raw.row, "stok_awal", "error", "INVALID_QUANTITY", openingRaw));
      } else {
        openingQuantity = openingRaw;
      }
    }
    let minimumQuantity = "0";
    const minimumRaw = valueOf(values, "stok_minimum");
    if (minimumRaw.length > 0) {
      if (!quantitySchema.safeParse(minimumRaw).success) {
        issues.push(issue(sheet, raw.row, "stok_minimum", "error", "INVALID_QUANTITY", minimumRaw));
      } else {
        minimumQuantity = minimumRaw;
      }
    }

    if (normalizedSku) {
      const first = firstRowBySku.get(normalizedSku);
      if (first !== undefined) {
        issues.push(issue(sheet, raw.row, "sku*", "error", "DUPLICATE_IN_FILE", skuRaw));
      } else {
        firstRowBySku.set(normalizedSku, raw.row);
      }
    }

    let existingPartId: string | null = null;
    let skip = false;
    if (normalizedSku) {
      const existing = lookups.partsBySku.get(normalizedSku);
      if (existing) {
        existingPartId = existing.id;
        issues.push(issue(sheet, raw.row, "sku*", "warning", "DUPLICATE_PART", skuRaw));
        if (existing.stockExists) {
          issues.push(issue(sheet, raw.row, "stok_awal", "warning", "PART_STOCK_EXISTS", ""));
          skip = true;
        } else {
          issues.push(
            issue(sheet, raw.row, "stok_awal", "warning", "PART_EXISTING_STOCK_CREATED", ""),
          );
        }
      }
    }

    rows.push({
      row: raw.row,
      sku,
      normalizedSku,
      name,
      unit,
      costPrice,
      sellingPrice,
      openingQuantity,
      minimumQuantity,
      existingPartId,
      skip,
    });
  }
  return { rows, issues };
}

function countSheet(
  sheet: ImportSheetName,
  type: ImportJobType,
  totalRows: number,
  rows: { row: number; skip: boolean }[],
  issues: ImportIssue[],
): ImportPreviewSheet {
  const errorRows = new Set<number>();
  const warningRows = new Set<number>();
  for (const item of issues) {
    if (item.severity === "error") errorRows.add(item.row);
    else warningRows.add(item.row);
  }
  for (const row of errorRows) warningRows.delete(row);
  const validRows = totalRows - errorRows.size;
  const skippedRows = rows.filter((row) => !errorRows.has(row.row) && row.skip).length;
  return {
    sheet,
    type,
    totalRows,
    validRows,
    errorRows: errorRows.size,
    warningRows: warningRows.size,
    skippedRows,
    createRows: validRows - skippedRows,
  };
}

export function validateImport(parsed: ParsedWorkbook, lookups: ImportLookups): ValidatedImport {
  const customersResult = validateCustomers(parsed, lookups);
  const customerErrorRows = new Set(
    customersResult.issues.filter((item) => item.severity === "error").map((item) => item.row),
  );
  const validCustomerPhones = new Set(
    customersResult.rows
      .filter((row) => !customerErrorRows.has(row.row) && row.normalizedPhone !== null)
      .map((row) => row.normalizedPhone as string),
  );
  const vehiclesResult = validateVehicles(parsed, lookups, validCustomerPhones);
  const partsResult = validateParts(parsed, lookups);

  const issues = [...customersResult.issues, ...vehiclesResult.issues, ...partsResult.issues];
  const sheets = [
    countSheet(
      "Pelanggan",
      "customers",
      parsed.sheets.Pelanggan.rows.length,
      customersResult.rows,
      customersResult.issues,
    ),
    countSheet(
      "Kendaraan",
      "vehicles",
      parsed.sheets.Kendaraan.rows.length,
      vehiclesResult.rows,
      vehiclesResult.issues,
    ),
    countSheet(
      "Sparepart",
      "parts",
      parsed.sheets.Sparepart.rows.length,
      partsResult.rows,
      partsResult.issues,
    ),
  ];

  const errors = issues.filter((item) => item.severity === "error");
  const warnings = issues.filter((item) => item.severity === "warning");
  const totals = sheets.reduce(
    (accumulator, sheet) => ({
      totalRows: accumulator.totalRows + sheet.totalRows,
      validRows: accumulator.validRows + sheet.validRows,
      errorRows: accumulator.errorRows + sheet.errorRows,
      warningRows: accumulator.warningRows + sheet.warningRows,
      skippedRows: accumulator.skippedRows + sheet.skippedRows,
      createRows: accumulator.createRows + sheet.createRows,
    }),
    { totalRows: 0, validRows: 0, errorRows: 0, warningRows: 0, skippedRows: 0, createRows: 0 },
  );

  return {
    existingCustomerIdByPhone: lookups.customerIdsByPhone,
    customers: customersResult.rows,
    vehicles: vehiclesResult.rows,
    parts: partsResult.rows,
    sheets,
    totals,
    errors,
    warnings,
    truncated: errors.length > IMPORT_ISSUE_LIMIT || warnings.length > IMPORT_ISSUE_LIMIT,
    canCommit: errors.length === 0,
  };
}

export function sheetHasData(parsed: ParsedWorkbook, sheet: ImportSheetName): boolean {
  return parsed.sheets[sheet].rows.length > 0;
}

export function collectLookupKeys(parsed: ParsedWorkbook): {
  phones: string[];
  plates: string[];
  skus: string[];
} {
  const phones = new Set<string>();
  const plates = new Set<string>();
  const skus = new Set<string>();
  for (const raw of parsed.sheets.Pelanggan.rows) {
    const value = raw.cells["telepon*"];
    if (value && !value.formula) {
      const normalized = normalizePhone(value.text.trim());
      if (normalized) phones.add(normalized);
    }
  }
  for (const raw of parsed.sheets.Kendaraan.rows) {
    const plate = raw.cells["plat_nomor*"];
    if (plate && !plate.formula) {
      const normalized = normalizePlate(plate.text.trim());
      if (normalized) plates.add(normalized);
    }
    const phone = raw.cells["telepon_pelanggan*"];
    if (phone && !phone.formula) {
      const normalized = normalizePhone(phone.text.trim());
      if (normalized) phones.add(normalized);
    }
  }
  for (const raw of parsed.sheets.Sparepart.rows) {
    const value = raw.cells["sku*"];
    if (value && !value.formula) {
      const normalized = normalizeSku(value.text.trim());
      if (normalized) skus.add(normalized);
    }
  }
  return { phones: [...phones], plates: [...plates], skus: [...skus] };
}

export async function generateTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Workshop POS";
  workbook.created = new Date(0);

  const instructions = workbook.addWorksheet("Petunjuk");
  instructions.columns = [{ width: 100 }];
  const lines = [
    "Template impor data master Workshop POS",
    "",
    "Cara pakai:",
    "1. Isi sheet Pelanggan, Kendaraan, dan Sparepart. Jangan mengubah header.",
    "2. Kolom bertanda * wajib diisi.",
    "3. Maksimal 10 MB dan 5.000 baris data per sheet.",
    "4. Satu berkas diproses sekaligus: jika ada satu kesalahan, tidak ada data yang disimpan.",
    "5. Pelanggan dan kendaraan berlaku untuk outlet yang dipilih saat mengunggah.",
    "6. Sparepart bersifat global; stok awal dan stok minimum berlaku untuk outlet tersebut.",
    "7. Duplikat tidak ditimpa: pelanggan (telepon), kendaraan (plat), dan sparepart (SKU) dilewati dengan peringatan.",
    "8. Kendaraan terhubung ke pelanggan melalui nomor telepon yang dinormalisasi.",
    "",
    "Format angka:",
    "- Harga: angka desimal tanpa pemisah ribuan, maksimal 2 desimal.",
    "- Kuantitas: angka desimal, maksimal 3 desimal.",
    "- Tahun: bilangan bulat 1900–2100.",
    "- Odometer: bilangan bulat 0–10.000.000.",
  ];
  lines.forEach((line, index) => {
    instructions.getCell(index + 1, 1).value = line;
  });
  instructions.getRow(1).font = { bold: true, size: 14 };

  for (const sheet of IMPORT_SHEET_NAMES) {
    const worksheet = workbook.addWorksheet(sheet);
    worksheet.addRow([...IMPORT_HEADERS[sheet]]);
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F5F9" },
    };
    worksheet.columns.forEach((column, index) => {
      column.width = Math.max(14, (IMPORT_HEADERS[sheet][index] ?? "").length + 6);
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function sanitizeReportText(value: string): string {
  const cleaned = Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");
  const capped = cleaned.slice(0, 500);
  return /^\s*[=+\-@]/.test(capped) ? `'${capped}` : capped;
}

export async function generateErrorReport(issues: ImportIssue[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Workshop POS";
  const worksheet = workbook.addWorksheet("Kesalahan");
  worksheet.addRow(["Sheet", "Baris", "Kolom", "Tingkat", "Kode", "Pesan", "Nilai"]);
  worksheet.getRow(1).font = { bold: true };
  worksheet.columns = [
    { width: 14 },
    { width: 8 },
    { width: 18 },
    { width: 10 },
    { width: 24 },
    { width: 46 },
    { width: 30 },
  ];
  for (const item of issues) {
    worksheet.addRow([
      sanitizeReportText(item.sheet),
      item.row,
      sanitizeReportText(item.column),
      item.severity === "error" ? "Kesalahan" : "Peringatan",
      sanitizeReportText(item.code),
      sanitizeReportText(item.message),
      sanitizeReportText(item.value ?? ""),
    ]);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
