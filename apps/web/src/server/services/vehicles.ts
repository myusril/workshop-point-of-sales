import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import type {
  CreateVehicleInput,
  UpdateVehicleInput,
  Vehicle,
  VehicleListQuery,
} from "@workshop/contracts";
import { canWriteVehicles, normalizePlate, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, customers, vehicles } from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet, resolveActiveOutletOrNotFound } from "./outlet-scope";
import { isPostgresError } from "./postgres";

const vehicleColumns = {
  id: vehicles.id,
  outletId: vehicles.outletId,
  customerId: vehicles.customerId,
  plateNumber: vehicles.plateNumber,
  normalizedPlate: vehicles.normalizedPlate,
  make: vehicles.make,
  model: vehicles.model,
  modelYear: vehicles.modelYear,
  color: vehicles.color,
  vin: vehicles.vin,
  lastOdometer: vehicles.lastOdometer,
  createdAt: vehicles.createdAt,
  updatedAt: vehicles.updatedAt,
  customerName: customers.name,
};

type VehicleRow = {
  id: string;
  outletId: string;
  customerId: string;
  plateNumber: string;
  normalizedPlate: string;
  make: string | null;
  model: string | null;
  modelYear: number | null;
  color: string | null;
  vin: string | null;
  lastOdometer: number | null;
  createdAt: Date;
  updatedAt: Date;
  customerName: string;
};

function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    outletId: row.outletId,
    customerId: row.customerId,
    plateNumber: row.plateNumber,
    make: row.make,
    model: row.model,
    modelYear: row.modelYear,
    color: row.color,
    vin: row.vin,
    lastOdometer: row.lastOdometer,
    customer: { id: row.customerId, name: row.customerName },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function plateConflict(vehicleId: string): ApiError {
  return new ApiError(409, "VEHICLE_PLATE_TAKEN", "A vehicle with that plate already exists", {
    vehicleId,
  });
}

function requireNormalizedPlate(plateNumber: string): string {
  const normalized = normalizePlate(plateNumber);
  if (!normalized) {
    throw validationFailed([{ path: "plateNumber", message: "Nomor polisi tidak valid" }]);
  }
  return normalized;
}

async function findVehicleIdByPlate(
  outletId: string,
  normalizedPlate: string,
): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(and(eq(vehicles.outletId, outletId), eq(vehicles.normalizedPlate, normalizedPlate)))
    .limit(1);
  return row?.id;
}

export async function listVehiclesPage(
  actor: Actor,
  outletId: string,
  query: VehicleListQuery,
): Promise<{ data: Vehicle[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  return queryVehicles(outletId, query);
}

export async function listCustomerVehiclesPage(
  actor: Actor,
  outletId: string,
  customerId: string,
  query: VehicleListQuery,
): Promise<{ data: Vehicle[]; nextCursor?: string }> {
  await resolveActiveOutletOrNotFound(actor, outletId, "CUSTOMER_NOT_FOUND");
  const [customer] = await getDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.outletId, outletId)))
    .limit(1);
  if (!customer) throw notFound("CUSTOMER_NOT_FOUND");
  return queryVehicles(outletId, query, customerId);
}

async function queryVehicles(
  outletId: string,
  query: VehicleListQuery,
  forcedCustomerId?: string,
): Promise<{ data: Vehicle[]; nextCursor?: string }> {
  const conditions: SQL[] = [eq(vehicles.outletId, outletId)];
  const customerId = forcedCustomerId ?? query.customerId;
  if (customerId) conditions.push(eq(vehicles.customerId, customerId));

  if (query.q) {
    const plate = normalizePlate(query.q);
    const search = [ilike(vehicles.make, `%${query.q}%`), ilike(vehicles.model, `%${query.q}%`)];
    if (plate) search.push(ilike(vehicles.normalizedPlate, `%${plate}%`));
    conditions.push(or(...search) as SQL);
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(vehicles.createdAt, createdAt),
        and(eq(vehicles.createdAt, createdAt), lt(vehicles.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(vehicleColumns)
    .from(vehicles)
    .innerJoin(customers, eq(customers.id, vehicles.customerId))
    .where(and(...conditions))
    .orderBy(desc(vehicles.createdAt), desc(vehicles.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toVehicle),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.createdAt.toISOString()], last.id) }
      : {}),
  };
}

export async function getVehicle(
  actor: Actor,
  outletId: string,
  vehicleId: string,
): Promise<Vehicle> {
  await resolveActiveOutletOrNotFound(actor, outletId, "VEHICLE_NOT_FOUND");
  const [row] = await getDb()
    .select(vehicleColumns)
    .from(vehicles)
    .innerJoin(customers, eq(customers.id, vehicles.customerId))
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("VEHICLE_NOT_FOUND");
  return toVehicle(row);
}

export async function createVehicle(
  actor: Actor,
  outletId: string,
  input: CreateVehicleInput,
): Promise<Vehicle> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteVehicles(actor, outletId)) throw forbidden("VEHICLE_WRITE_FORBIDDEN");

  const [customer] = await getDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, input.customerId), eq(customers.outletId, outletId)))
    .limit(1);
  if (!customer) throw notFound("CUSTOMER_NOT_FOUND");

  const normalizedPlate = requireNormalizedPlate(input.plateNumber);
  const existingId = await findVehicleIdByPlate(outletId, normalizedPlate);
  if (existingId) throw plateConflict(existingId);

  try {
    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(vehicles)
        .values({
          outletId,
          customerId: input.customerId,
          plateNumber: normalizedPlate,
          normalizedPlate,
          make: input.make ?? null,
          model: input.model ?? null,
          modelYear: input.modelYear ?? null,
          color: input.color ?? null,
          vin: input.vin ?? null,
          lastOdometer: input.lastOdometer ?? null,
        })
        .returning({ id: vehicles.id });
      if (!row) throw new Error("Vehicle insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "vehicle.create",
        entityType: "vehicle",
        entityId: row.id,
        metadata: { customerId: input.customerId, source: "manual" },
      });
      return row.id;
    });
    return getVehicle(actor, outletId, id);
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findVehicleIdByPlate(outletId, normalizedPlate);
      if (raceId) throw plateConflict(raceId);
    }
    throw error;
  }
}

export async function updateVehicle(
  actor: Actor,
  outletId: string,
  vehicleId: string,
  input: UpdateVehicleInput,
): Promise<Vehicle> {
  await resolveActiveOutletOrNotFound(actor, outletId, "VEHICLE_NOT_FOUND");
  if (!canWriteVehicles(actor, outletId)) throw forbidden("VEHICLE_WRITE_FORBIDDEN");

  const [current] = await getDb()
    .select(vehicleColumns)
    .from(vehicles)
    .innerJoin(customers, eq(customers.id, vehicles.customerId))
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.outletId, outletId)))
    .limit(1);
  if (!current) throw notFound("VEHICLE_NOT_FOUND");

  const normalizedPlate =
    input.plateNumber === undefined
      ? current.normalizedPlate
      : requireNormalizedPlate(input.plateNumber);
  if (normalizedPlate !== current.normalizedPlate) {
    const existingId = await findVehicleIdByPlate(outletId, normalizedPlate);
    if (existingId && existingId !== vehicleId) throw plateConflict(existingId);
  }

  const changedFields: string[] = [];
  if (input.plateNumber !== undefined && normalizedPlate !== current.normalizedPlate)
    changedFields.push("plateNumber");
  if (input.make !== undefined && (input.make ?? null) !== current.make) changedFields.push("make");
  if (input.model !== undefined && (input.model ?? null) !== current.model)
    changedFields.push("model");
  if (input.modelYear !== undefined && (input.modelYear ?? null) !== current.modelYear)
    changedFields.push("modelYear");
  if (input.color !== undefined && (input.color ?? null) !== current.color)
    changedFields.push("color");
  if (input.vin !== undefined && (input.vin ?? null) !== current.vin) changedFields.push("vin");
  if (input.lastOdometer !== undefined && (input.lastOdometer ?? null) !== current.lastOdometer)
    changedFields.push("lastOdometer");

  if (changedFields.length === 0) return toVehicle(current);

  try {
    await getDb().transaction(async (tx) => {
      await tx
        .update(vehicles)
        .set({
          ...(input.plateNumber === undefined
            ? {}
            : { plateNumber: normalizedPlate, normalizedPlate }),
          ...(input.make === undefined ? {} : { make: input.make }),
          ...(input.model === undefined ? {} : { model: input.model }),
          ...(input.modelYear === undefined ? {} : { modelYear: input.modelYear }),
          ...(input.color === undefined ? {} : { color: input.color }),
          ...(input.vin === undefined ? {} : { vin: input.vin }),
          ...(input.lastOdometer === undefined ? {} : { lastOdometer: input.lastOdometer }),
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, vehicleId));
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "vehicle.update",
        entityType: "vehicle",
        entityId: vehicleId,
        metadata: { changedFields },
      });
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findVehicleIdByPlate(outletId, normalizedPlate);
      if (raceId) throw plateConflict(raceId);
    }
    throw error;
  }
  return getVehicle(actor, outletId, vehicleId);
}
