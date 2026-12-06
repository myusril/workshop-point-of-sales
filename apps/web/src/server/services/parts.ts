import { and, asc, eq, gt, ilike, inArray, or, type SQL } from "drizzle-orm";
import type {
  CreatePartInput,
  Part,
  PartListQuery,
  RestrictedPart,
  UpdatePartInput,
} from "@workshop/contracts";
import { normalizeSku, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, parts } from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { cursorString, decodeCursor, encodeCursor } from "../pagination";
import { isPostgresError } from "./postgres";

const partColumns = {
  id: parts.id,
  sku: parts.sku,
  name: parts.name,
  unit: parts.unit,
  costPrice: parts.costPrice,
  sellingPrice: parts.sellingPrice,
  isActive: parts.isActive,
  createdAt: parts.createdAt,
  updatedAt: parts.updatedAt,
};

type PartRow = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: string;
  sellingPrice: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function toPart(row: PartRow): Part {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    unit: row.unit,
    costPrice: row.costPrice,
    sellingPrice: row.sellingPrice,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toRestrictedPart(row: PartRow): RestrictedPart {
  return { id: row.id, sku: row.sku, name: row.name, unit: row.unit, isActive: row.isActive };
}

export function canReadPartFinancialsGlobal(actor: Actor): boolean {
  if (actor.isOwner) return true;
  // The catalogue is global, so a non-mechanic membership anywhere grants full reads.
  return actor.memberships.some(
    (membership) => membership.role === "admin" || membership.role === "cashier",
  );
}

function skuConflict(partId: string): ApiError {
  return new ApiError(409, "PART_SKU_TAKEN", "A part with that SKU already exists", { partId });
}

function requireNormalizedSku(sku: string): string {
  const normalized = normalizeSku(sku);
  if (!normalized) {
    throw validationFailed([{ path: "sku", message: "SKU tidak valid" }]);
  }
  return normalized;
}

export async function listPartsPage(
  actor: Actor,
  query: PartListQuery,
): Promise<{ data: Part[] | RestrictedPart[]; nextCursor?: string }> {
  const restricted = !canReadPartFinancialsGlobal(actor);
  const conditions: SQL[] = [];
  if (!(query.includeInactive ?? false)) conditions.push(eq(parts.isActive, true));
  if (query.q) {
    conditions.push(or(ilike(parts.sku, `%${query.q}%`), ilike(parts.name, `%${query.q}%`)) as SQL);
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const sku = cursorString(cursor.keys[0] ?? null);
    conditions.push(
      or(gt(parts.sku, sku), and(eq(parts.sku, sku), gt(parts.id, cursor.id))) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(partColumns)
    .from(parts)
    .where(conditions.length === 0 ? undefined : and(...conditions))
    .orderBy(asc(parts.sku), asc(parts.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: restricted ? page.map(toRestrictedPart) : page.map(toPart),
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.sku], last.id) } : {}),
  };
}

export async function getPart(actor: Actor, partId: string): Promise<Part | RestrictedPart> {
  const [row] = await getDb().select(partColumns).from(parts).where(eq(parts.id, partId)).limit(1);
  if (!row) throw notFound("PART_NOT_FOUND");
  return canReadPartFinancialsGlobal(actor) ? toPart(row) : toRestrictedPart(row);
}

export async function createPart(actor: Actor, input: CreatePartInput): Promise<Part> {
  if (!actor.isOwner) throw forbidden("PARTS_WRITE_OWNER_ONLY");
  const sku = requireNormalizedSku(input.sku);
  const existingId = await findPartIdBySku(sku);
  if (existingId) throw skuConflict(existingId);

  try {
    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(parts)
        .values({
          sku,
          name: input.name,
          unit: input.unit,
          costPrice: input.costPrice,
          sellingPrice: input.sellingPrice,
          isActive: input.isActive ?? true,
        })
        .returning({ id: parts.id });
      if (!row) throw new Error("Part insert returned no row");
      await tx.insert(auditEvents).values({
        outletId: null,
        actorUserId: actor.userId,
        action: "part.create",
        entityType: "part",
        entityId: row.id,
        metadata: { sku },
      });
      return row.id;
    });
    return (await getPart(actor, id)) as Part;
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findPartIdBySku(sku);
      if (raceId) throw skuConflict(raceId);
    }
    throw error;
  }
}

export async function updatePart(
  actor: Actor,
  partId: string,
  input: UpdatePartInput,
): Promise<Part> {
  if (!actor.isOwner) throw forbidden("PARTS_WRITE_OWNER_ONLY");
  const [current] = await getDb()
    .select(partColumns)
    .from(parts)
    .where(eq(parts.id, partId))
    .limit(1);
  if (!current) throw notFound("PART_NOT_FOUND");

  const sku = input.sku === undefined ? current.sku : requireNormalizedSku(input.sku);
  if (sku !== current.sku) {
    const existingId = await findPartIdBySku(sku);
    if (existingId && existingId !== partId) throw skuConflict(existingId);
  }

  const changedFields: string[] = [];
  if (input.sku !== undefined && sku !== current.sku) changedFields.push("sku");
  if (input.name !== undefined && input.name !== current.name) changedFields.push("name");
  if (input.unit !== undefined && input.unit !== current.unit) changedFields.push("unit");
  if (input.costPrice !== undefined && input.costPrice !== current.costPrice)
    changedFields.push("costPrice");
  if (input.sellingPrice !== undefined && input.sellingPrice !== current.sellingPrice)
    changedFields.push("sellingPrice");
  if (input.isActive !== undefined && input.isActive !== current.isActive)
    changedFields.push("isActive");

  if (changedFields.length === 0) return toPart(current);

  const priceChanges: {
    costPrice?: { from: string; to: string };
    sellingPrice?: { from: string; to: string };
  } = {};
  if (input.costPrice !== undefined && input.costPrice !== current.costPrice) {
    priceChanges.costPrice = { from: current.costPrice, to: input.costPrice };
  }
  if (input.sellingPrice !== undefined && input.sellingPrice !== current.sellingPrice) {
    priceChanges.sellingPrice = { from: current.sellingPrice, to: input.sellingPrice };
  }
  const deactivating = input.isActive === false && current.isActive;

  try {
    await getDb().transaction(async (tx) => {
      await tx
        .update(parts)
        .set({
          ...(input.sku === undefined ? {} : { sku }),
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.unit === undefined ? {} : { unit: input.unit }),
          ...(input.costPrice === undefined ? {} : { costPrice: input.costPrice }),
          ...(input.sellingPrice === undefined ? {} : { sellingPrice: input.sellingPrice }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedAt: new Date(),
        })
        .where(eq(parts.id, partId));
      await tx.insert(auditEvents).values({
        outletId: null,
        actorUserId: actor.userId,
        action: deactivating ? "part.deactivate" : "part.update",
        entityType: "part",
        entityId: partId,
        metadata: deactivating
          ? { sku }
          : {
              sku,
              changedFields,
              ...(Object.keys(priceChanges).length === 0 ? {} : { priceChanges }),
            },
      });
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findPartIdBySku(sku);
      if (raceId) throw skuConflict(raceId);
    }
    throw error;
  }
  return (await getPart(actor, partId)) as Part;
}

export async function findPartIdBySku(sku: string): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.sku, sku))
    .limit(1);
  return row?.id;
}

/** Bulk lookup used by the importer; keys are normalized SKUs. */
export async function findPartsBySkus(
  skus: string[],
): Promise<Map<string, { id: string; sku: string }>> {
  if (skus.length === 0) return new Map();
  const rows = await getDb()
    .select({ id: parts.id, sku: parts.sku })
    .from(parts)
    .where(inArray(parts.sku, skus));
  return new Map(rows.map((row) => [row.sku, row]));
}
