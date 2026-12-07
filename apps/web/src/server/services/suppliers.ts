import { and, asc, eq, gt, ilike, or, type SQL } from "drizzle-orm";
import type {
  CreateSupplierInput,
  SupplierDetail,
  SupplierListItem,
  SupplierListQuery,
  UpdateSupplierInput,
} from "@workshop/contracts";
import { canReadSuppliers, canWriteSuppliers, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, suppliers } from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet } from "./outlet-scope";

const supplierListColumns = {
  id: suppliers.id,
  name: suppliers.name,
  contactName: suppliers.contactName,
  phone: suppliers.phone,
  email: suppliers.email,
  isActive: suppliers.isActive,
  updatedAt: suppliers.updatedAt,
};

const supplierDetailColumns = {
  ...supplierListColumns,
  address: suppliers.address,
  notes: suppliers.notes,
  createdAt: suppliers.createdAt,
};

type SupplierListRow = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  updatedAt: Date;
  address?: string | null;
  notes?: string | null;
  createdAt?: Date;
};

function isSupplierNameConflict(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === "23505" && candidate.constraint === "suppliers_outlet_name_unique") {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

function toSupplierListItem(row: SupplierListRow): SupplierListItem {
  return {
    id: row.id,
    name: row.name,
    contactName: row.contactName,
    phone: row.phone,
    email: row.email,
    isActive: row.isActive,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSupplierDetail(row: SupplierListRow): SupplierDetail {
  return {
    ...toSupplierListItem(row),
    address: row.address ?? null,
    notes: row.notes ?? null,
    createdAt: (row.createdAt ?? row.updatedAt).toISOString(),
  };
}

function nameTaken(): ApiError {
  return new ApiError(409, "SUPPLIER_NAME_TAKEN", "Nama supplier sudah dipakai di outlet ini");
}

export async function listSuppliersPage(
  actor: Actor,
  outletId: string,
  query: SupplierListQuery,
): Promise<{ data: SupplierListItem[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadSuppliers(actor, outletId)) throw forbidden("SUPPLIER_READ_FORBIDDEN");

  const conditions: SQL[] = [eq(suppliers.outletId, outletId)];
  if (query.status !== "all") conditions.push(eq(suppliers.isActive, query.status === "active"));
  if (query.q) {
    conditions.push(
      or(
        ilike(suppliers.name, `%${query.q}%`),
        ilike(suppliers.contactName, `%${query.q}%`),
        ilike(suppliers.phone, `%${query.q}%`),
        ilike(suppliers.email, `%${query.q}%`),
      ) as SQL,
    );
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const name = cursor.keys[0];
    if (name === null || name === undefined) {
      throw new ApiError(422, "VALIDATION_FAILED", "Cursor tidak valid", [
        { path: "cursor", message: "Cursor tidak valid" },
      ]);
    }
    conditions.push(
      or(
        gt(suppliers.name, name),
        and(eq(suppliers.name, name), gt(suppliers.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(supplierListColumns)
    .from(suppliers)
    .where(and(...conditions))
    .orderBy(asc(suppliers.name), asc(suppliers.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toSupplierListItem),
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.name], last.id) } : {}),
  };
}

export async function getSupplier(
  actor: Actor,
  outletId: string,
  supplierId: string,
): Promise<SupplierDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadSuppliers(actor, outletId)) throw forbidden("SUPPLIER_READ_FORBIDDEN");
  const [row] = await getDb()
    .select(supplierDetailColumns)
    .from(suppliers)
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("SUPPLIER_NOT_FOUND");
  return toSupplierDetail(row);
}

export async function createSupplier(
  actor: Actor,
  outletId: string,
  input: CreateSupplierInput,
): Promise<SupplierDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteSuppliers(actor, outletId)) throw forbidden("SUPPLIER_WRITE_FORBIDDEN");

  const changedFields = [
    "name",
    ...(["contactName", "phone", "email", "address", "notes"] as const).filter(
      (field) => input[field] !== undefined,
    ),
  ];

  try {
    const supplierId = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(suppliers)
        .values({
          outletId,
          name: input.name,
          contactName: input.contactName ?? null,
          phone: input.phone ?? null,
          email: input.email ?? null,
          address: input.address ?? null,
          notes: input.notes ?? null,
        })
        .returning({ id: suppliers.id });
      if (!row) throw new Error("Supplier insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "supplier.create",
        entityType: "supplier",
        entityId: row.id,
        metadata: { supplierId: row.id, isActive: true, changedFields },
      });
      return row.id;
    });
    return await getSupplier(actor, outletId, supplierId);
  } catch (error) {
    if (isSupplierNameConflict(error)) throw nameTaken();
    throw error;
  }
}

export async function updateSupplier(
  actor: Actor,
  outletId: string,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteSuppliers(actor, outletId)) throw forbidden("SUPPLIER_WRITE_FORBIDDEN");

  const [current] = await getDb()
    .select(supplierDetailColumns)
    .from(suppliers)
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.outletId, outletId)))
    .limit(1);
  if (!current) throw notFound("SUPPLIER_NOT_FOUND");

  const changedFields: string[] = [];
  if (input.name !== undefined && input.name !== current.name) changedFields.push("name");
  if (input.contactName !== undefined && (input.contactName ?? null) !== current.contactName) {
    changedFields.push("contactName");
  }
  if (input.phone !== undefined && (input.phone ?? null) !== current.phone)
    changedFields.push("phone");
  if (input.email !== undefined && (input.email ?? null) !== current.email)
    changedFields.push("email");
  if (input.address !== undefined && (input.address ?? null) !== current.address) {
    changedFields.push("address");
  }
  if (input.notes !== undefined && (input.notes ?? null) !== current.notes)
    changedFields.push("notes");

  if (changedFields.length === 0) return toSupplierDetail(current);

  try {
    await getDb().transaction(async (tx) => {
      await tx
        .update(suppliers)
        .set({
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.contactName === undefined ? {} : { contactName: input.contactName ?? null }),
          ...(input.phone === undefined ? {} : { phone: input.phone ?? null }),
          ...(input.email === undefined ? {} : { email: input.email ?? null }),
          ...(input.address === undefined ? {} : { address: input.address ?? null }),
          ...(input.notes === undefined ? {} : { notes: input.notes ?? null }),
          updatedAt: new Date(),
        })
        .where(eq(suppliers.id, supplierId));
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "supplier.update",
        entityType: "supplier",
        entityId: supplierId,
        metadata: { supplierId, changedFields },
      });
    });
  } catch (error) {
    if (isSupplierNameConflict(error)) throw nameTaken();
    throw error;
  }
  return getSupplier(actor, outletId, supplierId);
}

export async function deactivateSupplier(
  actor: Actor,
  outletId: string,
  supplierId: string,
): Promise<{ id: string; isActive: false }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteSuppliers(actor, outletId)) throw forbidden("SUPPLIER_WRITE_FORBIDDEN");

  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select({ id: suppliers.id, isActive: suppliers.isActive })
      .from(suppliers)
      .where(and(eq(suppliers.id, supplierId), eq(suppliers.outletId, outletId)))
      .for("update")
      .limit(1);
    if (!current) throw notFound("SUPPLIER_NOT_FOUND");
    if (!current.isActive) return { id: current.id, isActive: false };

    await tx
      .update(suppliers)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(suppliers.id, supplierId));
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "supplier.deactivate",
      entityType: "supplier",
      entityId: supplierId,
      metadata: { supplierId, isActive: false },
    });
    return { id: supplierId, isActive: false };
  });
}
