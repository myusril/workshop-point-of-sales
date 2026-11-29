import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type {
  CreateVehicleRequest,
  UpdateVehicleRequest,
  Vehicle,
  VehicleHistoryQuery,
  VehicleHistoryResponse,
  VehicleHistoryScope,
  VehicleListQuery,
  VehicleListResponse,
  VehicleResponse,
} from "@workshop-pos/contracts";
import {
  ANONYMIZED_CUSTOMER_NAME,
  createVehicleSchema,
  normalizePhoneNumber,
  updateVehicleSchema,
} from "@workshop-pos/contracts";
import {
  auditDenial,
  AuthError,
  can,
  denialMessage,
  uniqueViolationConstraint,
  type AuthContext,
} from "@workshop-pos/auth";
import { isValidPlate, normalizePlate, PLATE_MAX_LENGTH } from "@workshop-pos/core";
import {
  appendAuditEntry,
  customers,
  orderLines,
  orders,
  outlets,
  payments,
  vehicles,
  outletScoped,
  type Database,
} from "@workshop-pos/db";

import {
  assertRequestedOutletIsActive,
  chargeScopedMiss,
  denyForeignRecord,
  recordCrossOutletDenial,
  requireActiveOutlet,
} from "@/lib/outlet-scope";
import { toHistoryOrder, type HistoryLineSource } from "@/lib/vehicle-history";

/**
 * Vehicle master data + per-plate service history (FR-021–FR-024, FR-026,
 * FR-028, BR-006 as amended by ADR-0002, BR-012).
 *
 * Vehicles are outlet-owned: a row is keyed by `(outlet_id,
 * normalized_plate)`, so one plate may exist at two outlets, and the attached
 * customer must belong to the same outlet. Plates are normalized only through
 * `@workshop-pos/core`; the stored form is the identity, so a duplicate create
 * within the same outlet answers "reused" instead of writing a second row.
 * History reads are outlet-filtered and every cross-outlet attempt is audited
 * before it is refused.
 */

/** Drizzle's transaction handle is narrower than `Database` but has the same reads/writes. */
type TransactionHandle = Parameters<Parameters<Database["transaction"]>[0]>[0];

const VEHICLE_NOT_FOUND = "Kendaraan tidak ditemukan.";

function asDatabase(tx: TransactionHandle): Database {
  return tx as unknown as Database;
}

const VEHICLE_COLUMNS = {
  id: vehicles.id,
  normalizedPlate: vehicles.normalizedPlate,
  brand: vehicles.brand,
  model: vehicles.model,
  year: vehicles.year,
  color: vehicles.color,
  odometer: vehicles.odometer,
  vin: vehicles.vin,
  notes: vehicles.notes,
  customerId: vehicles.customerId,
  customerName: customers.name,
  customerAnonymizedAt: customers.anonymizedAt,
  createdAt: vehicles.createdAt,
  updatedAt: vehicles.updatedAt,
} as const;

/**
 * List projection: VIN and free-text notes are PD-03 fields no list column
 * renders, so they never leave the database for a list request. The edit dialog
 * reads the full record through the management-only detail read.
 */
const VEHICLE_LIST_COLUMNS = {
  id: vehicles.id,
  normalizedPlate: vehicles.normalizedPlate,
  brand: vehicles.brand,
  model: vehicles.model,
  year: vehicles.year,
  color: vehicles.color,
  odometer: vehicles.odometer,
  customerId: vehicles.customerId,
  customerName: customers.name,
  customerAnonymizedAt: customers.anonymizedAt,
  createdAt: vehicles.createdAt,
  updatedAt: vehicles.updatedAt,
} as const;

interface VehicleRow {
  id: string;
  normalizedPlate: string;
  brand: string;
  model: string;
  year: number | null;
  color: string | null;
  odometer: number | null;
  vin: string | null;
  notes: string | null;
  customerId: string;
  customerName: string;
  customerAnonymizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The list/history projection omits the PD-03 detail-only columns. */
type VehicleListRow = Omit<VehicleRow, "vin" | "notes">;

/** `%` and `_` are LIKE wildcards; a literal search term must not become one. */
function containsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

function fieldErrorsFrom(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key =
      issue.path
        .filter(
          (segment) =>
            typeof segment === "string" || typeof segment === "number",
        )
        .join(".") || "_root";
    const existing = fieldErrors[key];
    if (existing) existing.push(issue.message);
    else fieldErrors[key] = [issue.message];
  }
  return fieldErrors;
}

/** Re-validates at the service seam so direct callers get the same Bahasa errors. */
function parseInput<T>(
  schema: {
    safeParse: (value: unknown) =>
      | { success: true; data: T }
      | { success: false; error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] } };
  },
  value: unknown,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw AuthError.validation(fieldErrorsFrom(result.error.issues));
  }
  return result.data;
}

/**
 * BR-006 at the API boundary: raw input is accepted, the canonical plate is the
 * only stored form, and an empty or oversized result is a field error. The
 * contract already rejects a blank raw value, so an empty normalization means
 * the input held no letters or digits at all (`***`), not that it was missing.
 */
function canonicalPlate(raw: string): string {
  if (isValidPlate(raw)) return normalizePlate(raw);

  const normalized = normalizePlate(raw);
  throw AuthError.validation({
    plate: [
      normalized.length === 0
        ? "Nomor polisi hanya boleh huruf dan angka."
        : `Nomor polisi maksimal ${PLATE_MAX_LENGTH} karakter.`,
    ],
  });
}

/** Fields shared by the detail record, the list row, and the history vehicle. */
function toVehicleIdentity(row: VehicleListRow) {
  const customerAnonymized = row.customerAnonymizedAt !== null;
  return {
    id: row.id,
    normalizedPlate: row.normalizedPlate,
    brand: row.brand,
    model: row.model,
    year: row.year,
    color: row.color,
    odometer: row.odometer,
    customerId: row.customerId,
    customerName: customerAnonymized
      ? ANONYMIZED_CUSTOMER_NAME
      : row.customerName,
    customerAnonymized,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVehicle(row: VehicleRow): Vehicle {
  return {
    ...toVehicleIdentity(row),
    vin: row.vin,
    notes: row.notes,
  };
}

function vehicleListConditions(
  businessId: string,
  outletId: string,
  query: VehicleListQuery,
): SQL[] {
  const conditions: SQL[] = [
    eq(vehicles.businessId, businessId),
    eq(vehicles.outletId, outletId),
    isNull(vehicles.deletedAt),
    // Every list/count query joins the owner, so a removed customer's vehicles
    // drop out of the list instead of rendering a dangling row.
    isNull(customers.deletedAt),
  ];

  if (query.customerId) {
    conditions.push(eq(vehicles.customerId, query.customerId));
  }

  const term = query.q?.trim();
  if (term) {
    const pattern = containsPattern(term);
    const normalized = normalizePlate(term);
    const normalizedPhone = normalizePhoneNumber(term);
    const matches: SQL[] = [
      ilike(vehicles.brand, pattern),
      ilike(vehicles.model, pattern),
      ilike(customers.name, pattern),
      ilike(customers.phone, pattern),
    ];
    // A raw plate ("b 1234 xyz") only matches after normalization.
    if (normalized.length > 0) {
      matches.unshift(ilike(vehicles.normalizedPlate, containsPattern(normalized)));
    }
    // A formatted phone ("+62 812-3456") only matches the canonical column
    // after normalization; the raw clause above still covers digit substrings.
    if (normalizedPhone.length > 0 && normalizedPhone !== term) {
      matches.push(ilike(customers.phone, containsPattern(normalizedPhone)));
    }
    const match = or(...matches);
    if (match) conditions.push(match);
  }

  return conditions;
}

export async function listVehicles(
  db: Database,
  context: AuthContext,
  query: VehicleListQuery,
): Promise<VehicleListResponse> {
  const active = await requireActiveOutlet(db, context);
  const conditions = vehicleListConditions(active.businessId, active.outletId, query);

  const [rows, countRows] = await Promise.all([
    db
      .select(VEHICLE_LIST_COLUMNS)
      .from(vehicles)
      .innerJoin(
        customers,
        and(
          eq(customers.id, vehicles.customerId),
          eq(customers.businessId, active.businessId),
          eq(customers.outletId, active.outletId),
        ),
      )
      .where(and(...conditions))
      .orderBy(
        query.dir === "asc"
          ? asc(
              query.sort === "plate"
                ? vehicles.normalizedPlate
                : query.sort === "brand"
                  ? vehicles.brand
                  : vehicles.updatedAt,
            )
          : desc(
              query.sort === "plate"
                ? vehicles.normalizedPlate
                : query.sort === "brand"
                  ? vehicles.brand
                  : vehicles.updatedAt,
            ),
        asc(vehicles.id),
      )
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(vehicles)
      .innerJoin(
        customers,
        and(
          eq(customers.id, vehicles.customerId),
          eq(customers.businessId, active.businessId),
          eq(customers.outletId, active.outletId),
        ),
      )
      .where(and(...conditions)),
  ]);

  const total = countRows[0]?.total ?? 0;

  return {
    items: rows.map(toVehicleIdentity),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

async function loadVehicle(
  db: Database,
  businessId: string,
  outletId: string,
  id: string,
): Promise<VehicleRow | null> {
  const [row] = await db
    .select(VEHICLE_COLUMNS)
    .from(vehicles)
    .innerJoin(
      customers,
      and(
        eq(customers.id, vehicles.customerId),
        eq(customers.businessId, businessId),
        eq(customers.outletId, outletId),
      ),
    )
    .where(
      and(
        eq(vehicles.id, id),
        eq(vehicles.businessId, businessId),
        eq(vehicles.outletId, outletId),
        isNull(vehicles.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Detects a vehicle that exists for this business only in another outlet, so
 * the caller can audit the attempt before answering the same not-found as a
 * missing id. Returns the foreign outlet id, never its data.
 */
async function foreignOutletForVehicle(
  db: Database,
  businessId: string,
  outletId: string,
  id: string,
): Promise<string | null> {
  const [row] = await db
    .select({ outletId: vehicles.outletId })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.id, id),
        eq(vehicles.businessId, businessId),
        ne(vehicles.outletId, outletId),
      ),
    )
    .limit(1);
  return row?.outletId ?? null;
}

/**
 * Full record, including VIN and notes, for the edit screen. Management-only
 * (PD-03): the list and the plate history already answer every read the floor
 * roles need, and a denial is audited like the other personal-data reads.
 */
export async function getVehicle(
  db: Database,
  context: AuthContext,
  id: string,
): Promise<Vehicle> {
  if (!can(context.user.role, "manage_customers")) {
    await auditDenial(db, context, {
      action: "manage_customers",
      entityType: "vehicle",
      entityId: id,
    });
    throw AuthError.forbidden(denialMessage("manage_customers"));
  }

  const active = await requireActiveOutlet(db, context);
  const row = await loadVehicle(db, active.businessId, active.outletId, id);
  if (!row) {
    chargeScopedMiss(context, "manage_customers");
    const foreign = await foreignOutletForVehicle(
      db,
      active.businessId,
      active.outletId,
      id,
    );
    if (foreign) {
      await denyForeignRecord(db, context, {
        action: "manage_customers",
        entityType: "vehicle",
        entityId: id,
        requestedOutletId: foreign,
        notFoundMessage: VEHICLE_NOT_FOUND,
      });
    }
    throw AuthError.notFound(VEHICLE_NOT_FOUND);
  }
  return toVehicle(row);
}

/**
 * Reuse path (AC4.2): the per-outlet unique constraint, not a prior SELECT, is
 * the authority, so two concurrent creates in one outlet still produce exactly
 * one row. The existing vehicle is returned untouched; soft-deleted rows still
 * own the plate, which is why this read does not filter `deletedAt`. The lookup
 * is outlet-scoped: the same plate at another outlet is a different record.
 */
async function loadVehicleByPlate(
  db: Database,
  businessId: string,
  outletId: string,
  normalizedPlate: string,
): Promise<VehicleRow | null> {
  const [row] = await db
    .select(VEHICLE_COLUMNS)
    .from(vehicles)
    .innerJoin(
      customers,
      and(
        eq(customers.id, vehicles.customerId),
        eq(customers.businessId, businessId),
        eq(customers.outletId, vehicles.outletId),
      ),
    )
    .where(
      and(
        eq(vehicles.businessId, businessId),
        eq(vehicles.outletId, outletId),
        eq(vehicles.normalizedPlate, normalizedPlate),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** A vehicle may only be attached to a live, non-anonymized customer. */
function requireAssignableCustomer(
  row: { id: string; name: string; anonymizedAt: Date | null } | undefined,
): { id: string; name: string; anonymizedAt: Date | null } {
  if (!row) {
    throw AuthError.validation({
      customerId: ["Pelanggan tidak ditemukan."],
    });
  }
  if (row.anonymizedAt !== null) {
    throw AuthError.validation({
      customerId: [
        "Pelanggan telah dianonimkan sehingga tidak dapat menerima kendaraan baru.",
      ],
    });
  }
  return row;
}

async function foreignOutletForCustomer(
  db: Database,
  businessId: string,
  outletId: string,
  customerId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ outletId: customers.outletId })
    .from(customers)
    .where(
      and(
        eq(customers.id, customerId),
        eq(customers.businessId, businessId),
        ne(customers.outletId, outletId),
      ),
    )
    .limit(1);
  return row?.outletId ?? null;
}

/**
 * Resolves the assignable customer inside the active outlet. A customer in
 * another outlet answers the same validation as a missing one, after the
 * attempt is audited; the P1 database constraint remains the final guard.
 */
async function requireAssignableCustomerInOutlet(
  tx: TransactionHandle,
  db: Database,
  context: AuthContext,
  businessId: string,
  outletId: string,
  customerId: string,
): Promise<{ id: string; name: string; anonymizedAt: Date | null }> {
  const row = await lockCustomer(tx, businessId, outletId, customerId);
  if (!row) {
    chargeScopedMiss(context, "manage_customers");
    const foreign = await foreignOutletForCustomer(
      db,
      businessId,
      outletId,
      customerId,
    );
    if (foreign) {
      await recordCrossOutletDenial(db, context, {
        action: "manage_customers",
        entityType: "customer",
        entityId: customerId,
        requestedOutletId: foreign,
      });
    }
  }
  return requireAssignableCustomer(row);
}

async function lockCustomer(
  tx: TransactionHandle,
  businessId: string,
  outletId: string,
  customerId: string,
): Promise<{ id: string; name: string; anonymizedAt: Date | null } | undefined> {
  const [row] = await tx
    .select({
      id: customers.id,
      name: customers.name,
      anonymizedAt: customers.anonymizedAt,
    })
    .from(customers)
    .where(
      and(
        eq(customers.id, customerId),
        eq(customers.businessId, businessId),
        eq(customers.outletId, outletId),
        isNull(customers.deletedAt),
      ),
    )
    .limit(1)
    .for("share");
  return row;
}

export async function createVehicle(
  db: Database,
  context: AuthContext,
  input: CreateVehicleRequest,
): Promise<VehicleResponse> {
  if (!can(context.user.role, "manage_customers")) {
    // No row exists yet, so the audit target is the attempted-create sentinel.
    await auditDenial(db, context, {
      action: "manage_customers",
      entityType: "vehicle",
      entityId: "new",
    });
    throw AuthError.forbidden(denialMessage("manage_customers"));
  }

  const parsed = parseInput(createVehicleSchema, input);
  const normalizedPlate = canonicalPlate(parsed.plate);
  const active = await requireActiveOutlet(db, context);
  const businessId = active.businessId;
  const outletId = active.outletId;
  const fields = Object.keys(parsed).sort();

  try {
    const created = await db.transaction(async (tx) => {
      const customer = await requireAssignableCustomerInOutlet(
        tx,
        db,
        context,
        businessId,
        outletId,
        parsed.customerId,
      );

      const [vehicle] = await tx
        .insert(vehicles)
        .values({
          businessId,
          outletId,
          customerId: customer.id,
          normalizedPlate,
          brand: parsed.brand,
          model: parsed.model,
          year: parsed.year ?? null,
          color: parsed.color ?? null,
          odometer: parsed.odometer ?? null,
          vin: parsed.vin ?? null,
          notes: parsed.notes ?? null,
        })
        .returning();

      if (!vehicle) throw new Error("Vehicle insert returned no row");

      await appendAuditEntry(asDatabase(tx), active.scope, {
        action: "vehicle.created",
        entityType: "vehicle",
        entityId: vehicle.id,
        actorId: context.user.id,
        outletId,
        // Field names only: the plate and VIN are personal data (PD-02).
        after: { fields },
      });

      return toVehicle({
        ...vehicle,
        customerName: customer.name,
        customerAnonymizedAt: customer.anonymizedAt,
      });
    });

    return { item: created, reused: false };
  } catch (error) {
    if (
      uniqueViolationConstraint(error) ===
      "vehicles_outlet_id_normalized_plate_unique"
    ) {
      const existing = await loadVehicleByPlate(
        db,
        businessId,
        outletId,
        normalizedPlate,
      );
      if (existing) return { item: toVehicle(existing), reused: true };
    }
    throw error;
  }
}

export async function updateVehicle(
  db: Database,
  context: AuthContext,
  id: string,
  input: UpdateVehicleRequest,
): Promise<Vehicle> {
  if (!can(context.user.role, "manage_customers")) {
    await auditDenial(db, context, {
      action: "manage_customers",
      entityType: "vehicle",
      entityId: id,
    });
    throw AuthError.forbidden(denialMessage("manage_customers"));
  }

  const parsed = parseInput(updateVehicleSchema, input);
  const normalizedPlate =
    parsed.plate === undefined ? undefined : canonicalPlate(parsed.plate);
  const active = await requireActiveOutlet(db, context);
  const businessId = active.businessId;
  const outletId = active.outletId;

  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx
        .select(VEHICLE_COLUMNS)
        .from(vehicles)
        .innerJoin(
          customers,
          and(
            eq(customers.id, vehicles.customerId),
            eq(customers.businessId, businessId),
            eq(customers.outletId, outletId),
          ),
        )
        .where(
          and(
            eq(vehicles.id, id),
            eq(vehicles.businessId, businessId),
            eq(vehicles.outletId, outletId),
            isNull(vehicles.deletedAt),
          ),
        )
        .limit(1)
        .for("update", { of: vehicles });

      if (!current) {
        chargeScopedMiss(context, "manage_customers");
        const foreign = await foreignOutletForVehicle(
          tx as unknown as Database,
          businessId,
          outletId,
          id,
        );
        if (foreign) {
          await denyForeignRecord(db, context, {
            action: "manage_customers",
            entityType: "vehicle",
            entityId: id,
            requestedOutletId: foreign,
            notFoundMessage: VEHICLE_NOT_FOUND,
          });
        }
        throw AuthError.notFound(VEHICLE_NOT_FOUND);
      }

      const nextCustomer =
        parsed.customerId === undefined
          ? { id: current.customerId, name: current.customerName, anonymizedAt: current.customerAnonymizedAt }
          : await requireAssignableCustomerInOutlet(
              tx,
              db,
              context,
              businessId,
              outletId,
              parsed.customerId,
            );

      const nextPlate = normalizedPlate ?? current.normalizedPlate;
      const brand = parsed.brand ?? current.brand;
      const model = parsed.model ?? current.model;
      const year =
        parsed.year === undefined ? current.year : parsed.year;
      const color =
        parsed.color === undefined ? current.color : parsed.color;
      const odometer =
        parsed.odometer === undefined ? current.odometer : parsed.odometer;
      const vin = parsed.vin === undefined ? current.vin : parsed.vin;
      const notes =
        parsed.notes === undefined ? current.notes : parsed.notes;

      const fields: string[] = [];
      if (nextPlate !== current.normalizedPlate) fields.push("plate");
      if (nextCustomer.id !== current.customerId) fields.push("customerId");
      if (brand !== current.brand) fields.push("brand");
      if (model !== current.model) fields.push("model");
      if (year !== current.year) fields.push("year");
      if (color !== current.color) fields.push("color");
      if (odometer !== current.odometer) fields.push("odometer");
      if (vin !== current.vin) fields.push("vin");
      if (notes !== current.notes) fields.push("notes");

      if (fields.length === 0) return toVehicle(current);

      const [updated] = await tx
        .update(vehicles)
        .set({
          normalizedPlate: nextPlate,
          customerId: nextCustomer.id,
          brand,
          model,
          year,
          color,
          odometer,
          vin,
          notes,
          updatedAt: new Date(),
        })
        .where(
          and(eq(vehicles.id, current.id), eq(vehicles.businessId, businessId)),
        )
        .returning();

      if (!updated) throw new Error("Vehicle update returned no row");

      await appendAuditEntry(asDatabase(tx), active.scope, {
        action: "vehicle.updated",
        entityType: "vehicle",
        entityId: updated.id,
        actorId: context.user.id,
        outletId,
        before: { fields },
        after: { fields },
      });

      return toVehicle({
        ...updated,
        customerName: nextCustomer.name,
        customerAnonymizedAt: nextCustomer.anonymizedAt,
      });
    });
  } catch (error) {
    if (
      normalizedPlate !== undefined &&
      uniqueViolationConstraint(error) ===
        "vehicles_outlet_id_normalized_plate_unique"
    ) {
      const message = `Nomor polisi ${normalizedPlate} sudah digunakan kendaraan lain di outlet ini.`;
      throw AuthError.conflict(message, { plate: [message] });
    }
    throw error;
  }
}

async function outletNameOf(
  db: Database,
  businessId: string,
  outletId: string,
  context: AuthContext,
): Promise<string> {
  const known = context.outlets.find((outlet) => outlet.id === outletId);
  if (known) return known.name;

  const [row] = await db
    .select({ name: outlets.name })
    .from(outlets)
    .where(and(eq(outlets.id, outletId), eq(outlets.businessId, businessId)))
    .limit(1);

  return row?.name ?? "";
}

/**
 * Vehicle history is `orders where outlet_id = active_outlet` for every role
 * (ADR-0002 §9). Owner/Admin switch the active outlet instead of reading a
 * wider scope; an explicit outlet filter must equal the active outlet, and a
 * different assigned outlet is an audited cross-outlet attempt.
 */
async function resolveHistoryScope(
  db: Database,
  context: AuthContext,
  vehicleId: string,
  requestedOutletId: string | undefined,
): Promise<{ outletIds: string[]; scope: VehicleHistoryScope }> {
  const active = await requireActiveOutlet(db, context);

  await assertRequestedOutletIsActive(
    db,
    context,
    active.outletId,
    requestedOutletId,
    {
      action: "view_vehicle_history",
      entityType: "vehicle",
      entityId: vehicleId,
    },
  );

  return {
    outletIds: [active.outletId],
    scope: {
      allOutlets: false,
      outletId: active.outletId,
      outletName: await outletNameOf(
        db,
        active.businessId,
        active.outletId,
        context,
      ),
    },
  };
}

/**
 * `payments.amount` is the money applied to the balance; a cash tender's
 * returned change lives in `payments.changeAmount`, so it is never subtracted
 * again here.
 */
async function paidTotalsForOrders(
  db: Database,
  orderIds: readonly string[],
): Promise<Map<string, bigint>> {
  if (orderIds.length === 0) return new Map();

  const rows = await db
    .select({
      orderId: payments.orderId,
      paidTotal: sql<string>`coalesce(sum(${payments.amount}), 0)`,
    })
    .from(payments)
    .where(inArray(payments.orderId, [...orderIds]))
    .groupBy(payments.orderId);

  return new Map(rows.map((row) => [row.orderId, BigInt(row.paidTotal)]));
}

/**
 * One vehicle's service history, newest first, restricted to the caller's
 * outlets and rolled up over the whole scope (not only the current page).
 */
export async function getVehicleHistory(
  db: Database,
  context: AuthContext,
  id: string,
  query: VehicleHistoryQuery,
): Promise<VehicleHistoryResponse> {
  if (!can(context.user.role, "view_vehicle_history")) {
    await auditDenial(db, context, {
      action: "view_vehicle_history",
      entityType: "vehicle",
      entityId: id,
    });
    throw AuthError.forbidden(denialMessage("view_vehicle_history"));
  }

  const active = await requireActiveOutlet(db, context);
  const vehicleRow = await loadVehicle(db, active.businessId, active.outletId, id);
  if (!vehicleRow) {
    chargeScopedMiss(context, "view_vehicle_history");
    const foreign = await foreignOutletForVehicle(
      db,
      active.businessId,
      active.outletId,
      id,
    );
    if (foreign) {
      await denyForeignRecord(db, context, {
        action: "view_vehicle_history",
        entityType: "vehicle",
        entityId: id,
        requestedOutletId: foreign,
        notFoundMessage: VEHICLE_NOT_FOUND,
      });
    }
    throw AuthError.notFound(VEHICLE_NOT_FOUND);
  }

  const { outletIds, scope } = await resolveHistoryScope(
    db,
    context,
    vehicleRow.id,
    query.outletId,
  );

  const conditions = [
    outletScoped(orders, {
      businessId: active.businessId,
      outletIds,
    }),
    eq(orders.vehicleId, vehicleRow.id),
  ];

  // Per-order paid total as a joinable subquery, so the scope roll-up stays a
  // single aggregate query instead of loading every historical order. The
  // orders join inside the subquery keeps other tenants' (and other vehicles')
  // payments out of this plate's totals.
  const paidByOrderTotals = db
    .select({
      orderId: payments.orderId,
      paidTotal:
        sql<string>`coalesce(sum(${payments.amount}), 0)`.as(
          "paid_total",
        ),
    })
    .from(payments)
    .innerJoin(
      orders,
      and(
        eq(orders.id, payments.orderId),
        outletScoped(orders, {
          businessId: active.businessId,
          outletIds,
        }),
        eq(orders.vehicleId, vehicleRow.id),
      ),
    )
    .groupBy(payments.orderId)
    .as("paid_by_order");

  const [orderRows, countRows, totalsRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        kind: orders.kind,
        status: orders.status,
        createdAt: orders.createdAt,
        completedAt: orders.completedAt,
        paidAt: orders.paidAt,
        outletId: orders.outletId,
        outletName: outlets.name,
        odometer: orders.odometer,
        total: orders.total,
      })
      .from(orders)
      .innerJoin(
        outlets,
        and(
          eq(outlets.id, orders.outletId),
          eq(outlets.businessId, active.businessId),
        ),
      )
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt), asc(orders.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(orders)
      .where(and(...conditions)),
    db
      .select({
        visits: sql<number>`count(*) filter (where ${orders.status} <> 'VOID')`.mapWith(
          Number,
        ),
        totalSpent: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.status} <> 'VOID'), 0)`,
        // Every non-void order owes its remaining balance, matching the
        // row-level rule in `@/lib/vehicle-history` (draft/estimated included).
        outstanding: sql<string>`coalesce(sum(greatest(${orders.total} - coalesce(${paidByOrderTotals.paidTotal}, 0), 0)) filter (where ${orders.status} <> 'VOID'), 0)`,
      })
      .from(orders)
      .leftJoin(
        paidByOrderTotals,
        eq(paidByOrderTotals.orderId, orders.id),
      )
      .where(and(...conditions)),
  ]);

  const total = countRows[0]?.total ?? 0;
  const totalsRow = totalsRows[0];

  const totals = {
    visits: totalsRow?.visits ?? 0,
    totalSpent: BigInt(totalsRow?.totalSpent ?? "0"),
    outstanding: BigInt(totalsRow?.outstanding ?? "0"),
  };

  const orderIds = orderRows.map((row) => row.id);
  const [lineRows, paidByOrder] = await Promise.all([
    orderIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            orderId: orderLines.orderId,
            lineType: orderLines.lineType,
            description: orderLines.description,
            quantity: orderLines.quantity,
            lineTotal: orderLines.lineTotal,
          })
          .from(orderLines)
          .where(inArray(orderLines.orderId, orderIds))
          .orderBy(
            asc(orderLines.sortOrder),
            asc(orderLines.createdAt),
            asc(orderLines.id),
          ),
    paidTotalsForOrders(db, orderIds),
  ]);

  const linesByOrder = new Map<string, HistoryLineSource[]>();
  for (const line of lineRows) {
    const lines = linesByOrder.get(line.orderId) ?? [];
    lines.push({
      lineType: line.lineType,
      description: line.description,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    });
    linesByOrder.set(line.orderId, lines);
  }

  const ordersOnPage = orderRows.map((row) =>
    toHistoryOrder({
      id: row.id,
      orderNumber: row.orderNumber,
      kind: row.kind,
      status: row.status,
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      paidAt: row.paidAt,
      outletId: row.outletId,
      outletName: row.outletName,
      odometer: row.odometer,
      total: row.total,
      paidTotal: paidByOrder.get(row.id) ?? 0n,
      lines: linesByOrder.get(row.id) ?? [],
    }),
  );

  return {
    vehicle: toVehicleIdentity(vehicleRow),
    orders: ordersOnPage,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
    totals: {
      visits: totals.visits,
      totalSpent: totals.totalSpent.toString(),
      outstanding: totals.outstanding.toString(),
    },
    scope,
  };
}
