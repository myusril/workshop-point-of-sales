import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import type {
  CreateCustomerInput,
  Customer,
  CustomerListQuery,
  RestrictedCustomer,
  UpdateCustomerInput,
} from "@workshop/contracts";
import {
  canReadCustomerPii,
  canWriteCustomers,
  normalizePhone,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, customers } from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet, resolveActiveOutletOrNotFound } from "./outlet-scope";
import { isPostgresError } from "./postgres";

const customerColumns = {
  id: customers.id,
  outletId: customers.outletId,
  name: customers.name,
  phone: customers.phone,
  normalizedPhone: customers.normalizedPhone,
  email: customers.email,
  address: customers.address,
  createdAt: customers.createdAt,
  updatedAt: customers.updatedAt,
};

type CustomerRow = {
  id: string;
  outletId: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  email: string | null;
  address: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    outletId: row.outletId,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function phoneConflict(customerId: string): ApiError {
  return new ApiError(409, "CUSTOMER_PHONE_TAKEN", "A customer with that phone already exists", {
    customerId,
  });
}

function requireNormalizedPhone(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw validationFailed([{ path: "phone", message: "Nomor telepon tidak valid" }]);
  }
  return normalized;
}

export async function listCustomersPage(
  actor: Actor,
  outletId: string,
  query: CustomerListQuery,
): Promise<{ data: Customer[] | RestrictedCustomer[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  const restricted = !canReadCustomerPii(actor, outletId);

  const conditions: SQL[] = [eq(customers.outletId, outletId)];
  if (query.q) {
    const phone = normalizePhone(query.q);
    const search = [ilike(customers.name, `%${query.q}%`)];
    // Mechanics get a name-only projection; matching phone digits would leak existence.
    if (phone && !restricted) search.push(ilike(customers.normalizedPhone, `%${phone}%`));
    conditions.push(or(...search) as SQL);
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(customers.createdAt, createdAt),
        and(eq(customers.createdAt, createdAt), lt(customers.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(
      restricted
        ? {
            id: customers.id,
            outletId: customers.outletId,
            name: customers.name,
            createdAt: customers.createdAt,
          }
        : customerColumns,
    )
    .from(customers)
    .where(and(...conditions))
    .orderBy(desc(customers.createdAt), desc(customers.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: restricted
      ? page.map((row) => ({ id: row.id, outletId: row.outletId, name: row.name }))
      : page.map((row) => toCustomer(row as CustomerRow)),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.createdAt.toISOString()], last.id) }
      : {}),
  };
}

export async function getCustomer(
  actor: Actor,
  outletId: string,
  customerId: string,
): Promise<Customer | RestrictedCustomer> {
  await resolveActiveOutletOrNotFound(actor, outletId, "CUSTOMER_NOT_FOUND");
  const [row] = await getDb()
    .select(customerColumns)
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("CUSTOMER_NOT_FOUND");
  if (!canReadCustomerPii(actor, outletId)) {
    return { id: row.id, outletId: row.outletId, name: row.name };
  }
  return toCustomer(row);
}

export async function findCustomerIdByPhone(
  outletId: string,
  normalizedPhone: string,
): Promise<string | undefined> {
  const [row] = await getDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.outletId, outletId), eq(customers.normalizedPhone, normalizedPhone)))
    .limit(1);
  return row?.id;
}

export async function createCustomer(
  actor: Actor,
  outletId: string,
  input: CreateCustomerInput,
): Promise<Customer> {
  await resolveActiveOutlet(actor, outletId);
  if (!canWriteCustomers(actor, outletId)) throw forbidden("CUSTOMER_WRITE_FORBIDDEN");
  const normalizedPhone = requireNormalizedPhone(input.phone);
  const existingId = await findCustomerIdByPhone(outletId, normalizedPhone);
  if (existingId) throw phoneConflict(existingId);

  try {
    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(customers)
        .values({
          outletId,
          name: input.name,
          phone: input.phone,
          normalizedPhone,
          email: input.email ?? null,
          address: input.address ?? null,
        })
        .returning({ id: customers.id });
      if (!row) throw new Error("Customer insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "customer.create",
        entityType: "customer",
        entityId: row.id,
        metadata: { source: "manual" },
      });
      return row.id;
    });
    return (await getCustomer(actor, outletId, id)) as Customer;
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findCustomerIdByPhone(outletId, normalizedPhone);
      if (raceId) throw phoneConflict(raceId);
    }
    throw error;
  }
}

export async function updateCustomer(
  actor: Actor,
  outletId: string,
  customerId: string,
  input: UpdateCustomerInput,
): Promise<Customer> {
  await resolveActiveOutletOrNotFound(actor, outletId, "CUSTOMER_NOT_FOUND");
  if (!canWriteCustomers(actor, outletId)) throw forbidden("CUSTOMER_WRITE_FORBIDDEN");

  const [current] = await getDb()
    .select(customerColumns)
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.outletId, outletId)))
    .limit(1);
  if (!current) throw notFound("CUSTOMER_NOT_FOUND");

  const normalizedPhone =
    input.phone === undefined ? current.normalizedPhone : requireNormalizedPhone(input.phone);
  if (normalizedPhone !== current.normalizedPhone) {
    const existingId = await findCustomerIdByPhone(outletId, normalizedPhone);
    if (existingId && existingId !== customerId) throw phoneConflict(existingId);
  }

  const changedFields: string[] = [];
  if (input.name !== undefined && input.name !== current.name) changedFields.push("name");
  if (input.phone !== undefined && input.phone !== current.phone) changedFields.push("phone");
  if (input.email !== undefined && (input.email ?? null) !== current.email)
    changedFields.push("email");
  if (input.address !== undefined && (input.address ?? null) !== current.address)
    changedFields.push("address");

  if (changedFields.length === 0) return toCustomer(current);

  try {
    await getDb().transaction(async (tx) => {
      await tx
        .update(customers)
        .set({
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.phone === undefined ? {} : { phone: input.phone, normalizedPhone }),
          ...(input.email === undefined ? {} : { email: input.email ?? null }),
          ...(input.address === undefined ? {} : { address: input.address ?? null }),
          updatedAt: new Date(),
        })
        .where(eq(customers.id, customerId));
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "customer.update",
        entityType: "customer",
        entityId: customerId,
        metadata: { changedFields },
      });
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      const raceId = await findCustomerIdByPhone(outletId, normalizedPhone);
      if (raceId) throw phoneConflict(raceId);
    }
    throw error;
  }
  return (await getCustomer(actor, outletId, customerId)) as Customer;
}
