import { z } from "zod";
import { uuidSchema } from "./master-data";

export const IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS_PER_SHEET = 5000;
export const IMPORT_SHEET_NAMES = ["Pelanggan", "Kendaraan", "Sparepart"] as const;
export type ImportSheetName = (typeof IMPORT_SHEET_NAMES)[number];

export const IMPORT_HEADERS = {
  Pelanggan: ["nama*", "telepon*", "email", "alamat"],
  Kendaraan: [
    "plat_nomor*",
    "telepon_pelanggan*",
    "merek",
    "model",
    "tahun",
    "warna",
    "vin",
    "odometer",
  ],
  Sparepart: [
    "sku*",
    "nama*",
    "satuan*",
    "harga_beli*",
    "harga_jual*",
    "stok_awal",
    "stok_minimum",
  ],
} as const;

export const importSheetNameSchema = z.enum(IMPORT_SHEET_NAMES);
export type ImportSheetNameInput = z.infer<typeof importSheetNameSchema>;

export const importJobTypeSchema = z.enum(["customers", "vehicles", "parts"]);
export type ImportJobType = z.infer<typeof importJobTypeSchema>;

export const importSeveritySchema = z.enum(["error", "warning"]);
export type ImportSeverity = z.infer<typeof importSeveritySchema>;

export const importIssueCodeSchema = z.enum([
  "REQUIRED",
  "INVALID_PHONE",
  "INVALID_PLATE",
  "INVALID_SKU",
  "INVALID_EMAIL",
  "INVALID_TEXT",
  "INVALID_YEAR",
  "INVALID_ODOMETER",
  "INVALID_MONEY",
  "INVALID_QUANTITY",
  "DUPLICATE_IN_FILE",
  "CUSTOMER_NOT_FOUND",
  "FORMULA_CELL",
  "UNKNOWN_COLUMN",
  "DUPLICATE_CUSTOMER",
  "DUPLICATE_VEHICLE",
  "DUPLICATE_PART",
  "PART_STOCK_EXISTS",
  "PART_EXISTING_STOCK_CREATED",
]);
export type ImportIssueCode = z.infer<typeof importIssueCodeSchema>;

export const importIssueSchema = z.object({
  sheet: importSheetNameSchema,
  row: z.number().int().min(1),
  column: z.string().max(64),
  severity: importSeveritySchema,
  code: importIssueCodeSchema,
  message: z.string().min(1).max(300),
  value: z.string().max(200).optional(),
});
export type ImportIssue = z.infer<typeof importIssueSchema>;

export const importPreviewSheetSchema = z.object({
  sheet: importSheetNameSchema,
  type: importJobTypeSchema,
  totalRows: z.number().int().min(0),
  validRows: z.number().int().min(0),
  errorRows: z.number().int().min(0),
  warningRows: z.number().int().min(0),
  skippedRows: z.number().int().min(0),
  createRows: z.number().int().min(0),
});
export type ImportPreviewSheet = z.infer<typeof importPreviewSheetSchema>;

export const IMPORT_ISSUE_LIMIT = 1000;

export const importPreviewResponseSchema = z.object({
  data: z.object({
    file: z.object({ name: z.string(), sizeBytes: z.number().int().min(0) }),
    sheets: z.array(importPreviewSheetSchema),
    totals: z.object({
      totalRows: z.number().int().min(0),
      validRows: z.number().int().min(0),
      errorRows: z.number().int().min(0),
      warningRows: z.number().int().min(0),
      skippedRows: z.number().int().min(0),
      createRows: z.number().int().min(0),
    }),
    errors: z.array(importIssueSchema),
    warnings: z.array(importIssueSchema),
    truncated: z.boolean(),
    canCommit: z.boolean(),
  }),
});
export type ImportPreviewResponse = z.infer<typeof importPreviewResponseSchema>;

export const importJobSummarySchema = z.object({
  id: uuidSchema,
  type: importJobTypeSchema,
  status: z.string(),
  totalRows: z.number().int().min(0),
  succeededRows: z.number().int().min(0),
  failedRows: z.number().int().min(0),
});
export type ImportJobSummary = z.infer<typeof importJobSummarySchema>;

export const importCommitResponseSchema = z.object({
  data: z.object({
    jobs: z.array(importJobSummarySchema),
    totals: z.object({
      createdCustomers: z.number().int().min(0),
      createdVehicles: z.number().int().min(0),
      createdParts: z.number().int().min(0),
      stockRowsCreated: z.number().int().min(0),
      skippedRows: z.number().int().min(0),
      warnings: z.number().int().min(0),
    }),
  }),
});
export type ImportCommitResponse = z.infer<typeof importCommitResponseSchema>;

/** Every issue except the internal `value` field; used in API responses and audit. */
export function sanitizedIssue(issue: ImportIssue): Omit<ImportIssue, "value"> {
  const { value: _value, ...rest } = issue;
  return rest;
}

export const importIssueListSchema = z.array(importIssueSchema.omit({ value: true }));

export const importSheetTypeMap: Record<ImportSheetName, ImportJobType> = {
  Pelanggan: "customers",
  Kendaraan: "vehicles",
  Sparepart: "parts",
};
