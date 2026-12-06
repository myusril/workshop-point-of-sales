import { and, eq, inArray } from "drizzle-orm";
import {
  IMPORT_ISSUE_LIMIT,
  IMPORT_MAX_FILE_BYTES,
  importCommitResponseSchema,
  importPreviewResponseSchema,
  sanitizedIssue,
  type ImportCommitResponse,
  type ImportIssue,
  type ImportJobSummary,
  type ImportPreviewResponse,
  type ImportSheetName,
} from "@workshop/contracts";
import { canImportMasterData, canImportParts, parseQuantity, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import {
  auditEvents,
  customers,
  importJobs,
  inventoryStock,
  parts,
  stockMovements,
  vehicles,
} from "../db/schema";
import { ApiError, forbidden } from "../errors";
import {
  collectLookupKeys,
  generateErrorReport,
  parseWorkbook,
  sheetHasData,
  validateImport,
  type ImportLookups,
  type ParsedWorkbook,
  type ValidatedImport,
} from "./import-excel";
import { resolveActiveOutlet } from "./outlet-scope";
import { isPostgresError } from "./postgres";

type ImportUpload = { name: string; sizeBytes: number; buffer: Buffer };

type PreparedImport = {
  upload: ImportUpload;
  parsed: ParsedWorkbook;
  validated: ValidatedImport;
};

export async function readImportUpload(request: Request): Promise<ImportUpload> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > IMPORT_MAX_FILE_BYTES) {
    throw new ApiError(413, "IMPORT_FILE_TOO_LARGE", "Berkas melebihi batas 10 MB");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(422, "IMPORT_FILE_INVALID", "Berkas unggahan tidak valid");
  }
  const entry = form.get("file");
  if (!entry || typeof entry === "string") {
    throw new ApiError(422, "IMPORT_FILE_INVALID", "Berkas .xlsx wajib diunggah");
  }
  const name = entry.name;
  if (!/\.xlsx$/i.test(name) || /\.xlsm$/i.test(name)) {
    throw new ApiError(422, "IMPORT_FILE_INVALID", "Hanya berkas .xlsx yang didukung");
  }
  if (entry.size > IMPORT_MAX_FILE_BYTES) {
    throw new ApiError(413, "IMPORT_FILE_TOO_LARGE", "Berkas melebihi batas 10 MB");
  }
  const buffer = Buffer.from(await entry.arrayBuffer());
  if (buffer.byteLength > IMPORT_MAX_FILE_BYTES) {
    throw new ApiError(413, "IMPORT_FILE_TOO_LARGE", "Berkas melebihi batas 10 MB");
  }
  return { name: name.slice(0, 255), sizeBytes: buffer.byteLength, buffer };
}

async function loadLookups(outletId: string, parsed: ParsedWorkbook): Promise<ImportLookups> {
  const keys = collectLookupKeys(parsed);
  const db = getDb();

  const customerRows = keys.phones.length
    ? await db
        .select({ id: customers.id, normalizedPhone: customers.normalizedPhone })
        .from(customers)
        .where(
          and(eq(customers.outletId, outletId), inArray(customers.normalizedPhone, keys.phones)),
        )
    : [];
  const vehicleRows = keys.plates.length
    ? await db
        .select({ id: vehicles.id, normalizedPlate: vehicles.normalizedPlate })
        .from(vehicles)
        .where(and(eq(vehicles.outletId, outletId), inArray(vehicles.normalizedPlate, keys.plates)))
    : [];
  const partRows = keys.skus.length
    ? await db
        .select({ id: parts.id, sku: parts.sku })
        .from(parts)
        .where(inArray(parts.sku, keys.skus))
    : [];
  const stockRows = partRows.length
    ? await db
        .select({ partId: inventoryStock.partId })
        .from(inventoryStock)
        .where(
          and(
            eq(inventoryStock.outletId, outletId),
            inArray(
              inventoryStock.partId,
              partRows.map((row) => row.id),
            ),
          ),
        )
    : [];
  const stockedPartIds = new Set(stockRows.map((row) => row.partId));

  return {
    customerIdsByPhone: new Map(customerRows.map((row) => [row.normalizedPhone, row.id])),
    vehicleIdsByPlate: new Map(vehicleRows.map((row) => [row.normalizedPlate, row.id])),
    partsBySku: new Map(
      partRows.map((row) => [row.sku, { id: row.id, stockExists: stockedPartIds.has(row.id) }]),
    ),
  };
}

async function prepareImport(
  actor: Actor,
  outletId: string,
  request: Request,
): Promise<PreparedImport> {
  const upload = await readImportUpload(request);
  const parsed = await parseWorkbook(upload.buffer);
  if (!canImportParts(actor) && sheetHasData(parsed, "Sparepart")) {
    throw new ApiError(
      403,
      "PARTS_IMPORT_OWNER_ONLY",
      "Hanya Owner yang dapat mengimpor sheet Sparepart",
      { sheet: "Sparepart" },
    );
  }
  const lookups = await loadLookups(outletId, parsed);
  return { upload, parsed, validated: validateImport(parsed, lookups) };
}

async function authorizeOutletImport(actor: Actor, outletId: string): Promise<void> {
  await resolveActiveOutlet(actor, outletId);
  if (!canImportMasterData(actor, outletId)) throw forbidden("IMPORT_FORBIDDEN");
}

function sanitizedIssues(issues: ImportIssue[], limit: number) {
  return issues.slice(0, limit).map((item) => {
    const sanitized = sanitizedIssue(item);
    return sanitized;
  });
}

export async function previewImport(
  actor: Actor,
  outletId: string,
  request: Request,
): Promise<ImportPreviewResponse["data"]> {
  await authorizeOutletImport(actor, outletId);
  const { upload, validated } = await prepareImport(actor, outletId, request);
  return importPreviewResponseSchema.shape.data.parse({
    file: { name: upload.name, sizeBytes: upload.sizeBytes },
    sheets: validated.sheets,
    totals: validated.totals,
    errors: sanitizedIssues(validated.errors, IMPORT_ISSUE_LIMIT),
    warnings: sanitizedIssues(validated.warnings, IMPORT_ISSUE_LIMIT),
    truncated: validated.truncated,
    canCommit: validated.canCommit,
  });
}

export async function commitImport(
  actor: Actor,
  outletId: string,
  request: Request,
): Promise<ImportCommitResponse["data"]> {
  await authorizeOutletImport(actor, outletId);
  const { validated } = await prepareImport(actor, outletId, request);
  if (!validated.canCommit) {
    throw new ApiError(422, "IMPORT_VALIDATION_FAILED", "Berkas masih memiliki kesalahan", {
      errors: sanitizedIssues(validated.errors, IMPORT_ISSUE_LIMIT),
      warnings: sanitizedIssues(validated.warnings, IMPORT_ISSUE_LIMIT),
      truncated: validated.truncated,
    });
  }

  try {
    return await getDb().transaction(async (tx) => {
      const jobRows = await tx
        .insert(importJobs)
        .values(
          validated.sheets.map((sheet) => ({
            outletId,
            type: sheet.type,
            status: "committed",
            totalRows: sheet.totalRows,
            succeededRows: 0,
            failedRows: 0,
            errorSummary: null,
            createdBy: actor.userId,
          })),
        )
        .returning({
          id: importJobs.id,
          type: importJobs.type,
          totalRows: importJobs.totalRows,
        });
      const jobByType = new Map(jobRows.map((row) => [row.type, row]));
      const partsJob = jobByType.get("parts");
      if (!partsJob || !jobByType.get("customers") || !jobByType.get("vehicles")) {
        throw new Error("Import job rows were not created");
      }

      const errorRows = new Set(validated.errors.map((item) => `${item.sheet}:${item.row}`));
      const usable = <T extends { row: number }>(sheet: ImportSheetName, rows: T[]) =>
        rows.filter((row) => !errorRows.has(`${sheet}:${row.row}`));

      const customerRows = usable("Pelanggan", validated.customers);
      const customerIdByPhone = new Map(validated.existingCustomerIdByPhone);
      const newCustomers = customerRows.filter((row) => !row.skip);
      for (let index = 0; index < newCustomers.length; index += 500) {
        const batch = newCustomers.slice(index, index + 500);
        const inserted = await tx
          .insert(customers)
          .values(
            batch.map((row) => ({
              outletId,
              name: row.name,
              phone: row.phone,
              normalizedPhone: row.normalizedPhone as string,
              email: row.email,
              address: row.address,
            })),
          )
          .returning({ id: customers.id, normalizedPhone: customers.normalizedPhone });
        for (const row of inserted) customerIdByPhone.set(row.normalizedPhone, row.id);
      }

      const vehicleRows = usable("Kendaraan", validated.vehicles);
      const newVehicles = vehicleRows.filter((row) => !row.skip);
      for (let index = 0; index < newVehicles.length; index += 500) {
        const batch = newVehicles.slice(index, index + 500);
        await tx.insert(vehicles).values(
          batch.map((row) => {
            const customerId = row.customerPhone
              ? customerIdByPhone.get(row.customerPhone)
              : undefined;
            if (!customerId) {
              throw new ApiError(
                422,
                "IMPORT_VALIDATION_FAILED",
                "Pelanggan kendaraan tidak ditemukan",
              );
            }
            return {
              outletId,
              customerId,
              plateNumber: row.normalizedPlate as string,
              normalizedPlate: row.normalizedPlate as string,
              make: row.make,
              model: row.model,
              modelYear: row.modelYear,
              color: row.color,
              vin: row.vin,
              lastOdometer: row.lastOdometer,
            };
          }),
        );
      }

      const partRows = usable("Sparepart", validated.parts);
      const newPartRows = partRows.filter((row) => row.existingPartId === null && !row.skip);
      const stockOnlyRows = partRows.filter((row) => row.existingPartId !== null && !row.skip);
      const partIdBySku = new Map<string, string>();
      for (let index = 0; index < newPartRows.length; index += 500) {
        const batch = newPartRows.slice(index, index + 500);
        const inserted = await tx
          .insert(parts)
          .values(
            batch.map((row) => ({
              sku: row.normalizedSku as string,
              name: row.name,
              unit: row.unit,
              costPrice: row.costPrice,
              sellingPrice: row.sellingPrice,
            })),
          )
          .returning({ id: parts.id, sku: parts.sku });
        for (const row of inserted) partIdBySku.set(row.sku, row.id);
      }

      const stockValues: {
        outletId: string;
        partId: string;
        quantityOnHand: string;
        minimumQuantity: string;
      }[] = [];
      const movementValues: {
        outletId: string;
        partId: string;
        type: "opening";
        quantityDelta: string;
        unitCost: string;
        referenceType: string;
        referenceId: string;
        note: string;
        createdBy: string;
      }[] = [];
      const addStock = (
        partId: string,
        row: { openingQuantity: string; minimumQuantity: string; costPrice: string },
      ) => {
        stockValues.push({
          outletId,
          partId,
          quantityOnHand: row.openingQuantity,
          minimumQuantity: row.minimumQuantity,
        });
        if (parseQuantity(row.openingQuantity) > 0n) {
          movementValues.push({
            outletId,
            partId,
            type: "opening",
            quantityDelta: row.openingQuantity,
            unitCost: row.costPrice,
            referenceType: "import",
            referenceId: partsJob.id,
            note: "impor stok awal",
            createdBy: actor.userId,
          });
        }
      };
      for (const row of newPartRows) {
        const partId = partIdBySku.get(row.normalizedSku as string);
        if (!partId) throw new Error("Inserted part missing from map");
        addStock(partId, row);
      }
      for (const row of stockOnlyRows) {
        addStock(row.existingPartId as string, row);
      }
      for (let index = 0; index < stockValues.length; index += 500) {
        await tx.insert(inventoryStock).values(stockValues.slice(index, index + 500));
      }
      for (let index = 0; index < movementValues.length; index += 500) {
        await tx.insert(stockMovements).values(movementValues.slice(index, index + 500));
      }

      const succeededByType = new Map<string, number>([
        ["customers", newCustomers.length],
        ["vehicles", newVehicles.length],
        ["parts", newPartRows.length + stockOnlyRows.length],
      ]);
      const summaryByType = new Map<string, { skipped: number; warnings: number }>();
      for (const sheet of validated.sheets) {
        const sheetWarnings = validated.warnings.filter(
          (item) => item.sheet === sheet.sheet,
        ).length;
        summaryByType.set(sheet.type, {
          skipped: sheet.skippedRows,
          warnings: sheetWarnings,
        });
      }

      const jobs: ImportJobSummary[] = [];
      for (const job of jobRows) {
        const succeeded = succeededByType.get(job.type) ?? 0;
        const summary = summaryByType.get(job.type) ?? { skipped: 0, warnings: 0 };
        const errorSummary = {
          warnings: summary.warnings,
          skippedRows: summary.skipped,
          counts: { created: succeeded, skipped: summary.skipped },
        };
        await tx
          .update(importJobs)
          .set({ succeededRows: succeeded, errorSummary })
          .where(eq(importJobs.id, job.id));
        jobs.push({
          id: job.id,
          type: job.type as ImportJobSummary["type"],
          status: "committed",
          totalRows: job.totalRows,
          succeededRows: succeeded,
          failedRows: 0,
        });
      }

      const totals = {
        createdCustomers: newCustomers.length,
        createdVehicles: newVehicles.length,
        createdParts: newPartRows.length,
        stockRowsCreated: stockValues.length,
        skippedRows: validated.totals.skippedRows,
        warnings: validated.warnings.length,
      };
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "import.commit",
        entityType: "import",
        entityId: null,
        metadata: { jobs, totals },
      });

      return importCommitResponseSchema.shape.data.parse({ jobs, totals });
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      throw new ApiError(409, "IMPORT_CONFLICT", "Data berubah saat impor; ulangi unggahan");
    }
    throw error;
  }
}

export async function errorReportForImport(
  actor: Actor,
  outletId: string,
  request: Request,
): Promise<Buffer> {
  await authorizeOutletImport(actor, outletId);
  const { validated } = await prepareImport(actor, outletId, request);
  return generateErrorReport([...validated.errors, ...validated.warnings]);
}

export function assertTemplateAllowed(actor: Actor): void {
  const allowed =
    actor.isOwner || actor.memberships.some((membership) => membership.role === "admin");
  if (!allowed) throw forbidden("IMPORT_FORBIDDEN");
}
