import { and, asc, eq, gt, ilike, or, type SQL } from "drizzle-orm";
import type {
  CreateMechanicInput,
  Mechanic,
  MechanicListQuery,
  UpdateMechanicInput,
} from "@workshop/contracts";
import { canManageMechanics, canReadMechanics, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, mechanics, users } from "../db/schema";
import { conflict, forbidden, notFound } from "../errors";
import { cursorString, decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet, resolveActiveOutletOrNotFound } from "./outlet-scope";
import { isPostgresError } from "./postgres";

const mechanicColumns = {
  id: mechanics.id,
  outletId: mechanics.outletId,
  userId: mechanics.userId,
  name: mechanics.name,
  phone: mechanics.phone,
  isActive: mechanics.isActive,
  createdAt: mechanics.createdAt,
  updatedAt: mechanics.updatedAt,
};

type MechanicRow = {
  id: string;
  outletId: string;
  userId: string | null;
  name: string;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function toMechanic(row: MechanicRow): Mechanic {
  return {
    id: row.id,
    outletId: row.outletId,
    userId: row.userId,
    name: row.name,
    phone: row.phone,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listMechanicsPage(
  actor: Actor,
  outletId: string,
  query: MechanicListQuery,
): Promise<{ data: Mechanic[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  const canManage = canManageMechanics(actor, outletId);
  const canReadAll = canReadMechanics(actor, outletId);
  const conditions: SQL[] = [eq(mechanics.outletId, outletId)];

  if (canManage) {
    if (query.isActive !== undefined) conditions.push(eq(mechanics.isActive, query.isActive));
  } else if (canReadAll) {
    conditions.push(eq(mechanics.isActive, true));
  } else {
    conditions.push(eq(mechanics.userId, actor.userId));
  }

  if (query.q) conditions.push(ilike(mechanics.name, `%${query.q}%`));

  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const name = cursorString(cursor.keys[0] ?? null);
    conditions.push(
      or(
        gt(mechanics.name, name),
        and(eq(mechanics.name, name), gt(mechanics.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(mechanicColumns)
    .from(mechanics)
    .where(and(...conditions))
    .orderBy(asc(mechanics.name), asc(mechanics.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toMechanic),
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.name], last.id) } : {}),
  };
}

export async function getMechanic(
  actor: Actor,
  outletId: string,
  mechanicId: string,
): Promise<Mechanic> {
  await resolveActiveOutletOrNotFound(actor, outletId, "MECHANIC_NOT_FOUND");
  const [row] = await getDb()
    .select(mechanicColumns)
    .from(mechanics)
    .where(and(eq(mechanics.id, mechanicId), eq(mechanics.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("MECHANIC_NOT_FOUND");
  if (!canReadMechanics(actor, outletId) && row.userId !== actor.userId) {
    throw notFound("MECHANIC_NOT_FOUND");
  }
  return toMechanic(row);
}

export async function createMechanic(
  actor: Actor,
  outletId: string,
  input: CreateMechanicInput,
): Promise<Mechanic> {
  await resolveActiveOutlet(actor, outletId);
  if (!canManageMechanics(actor, outletId)) throw forbidden("MECHANIC_MANAGE_FORBIDDEN");

  const userId = input.userId ?? null;
  if (userId) {
    const [user] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) throw notFound("USER_NOT_FOUND");
    await assertUserUnlinked(userId);
  }

  try {
    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(mechanics)
        .values({
          outletId,
          name: input.name,
          phone: input.phone ?? null,
          userId,
        })
        .returning({ id: mechanics.id, isActive: mechanics.isActive });
      if (!row) throw new Error("Mechanic insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "mechanic.create",
        entityType: "mechanic",
        entityId: row.id,
        metadata: { userId, isActive: row.isActive },
      });
      return row.id;
    });
    return getMechanic(actor, outletId, id);
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      throw conflict("MECHANIC_USER_LINKED", "This user is already linked to a mechanic");
    }
    throw error;
  }
}

export async function updateMechanic(
  actor: Actor,
  outletId: string,
  mechanicId: string,
  input: UpdateMechanicInput,
): Promise<Mechanic> {
  await resolveActiveOutletOrNotFound(actor, outletId, "MECHANIC_NOT_FOUND");
  if (!canManageMechanics(actor, outletId)) throw forbidden("MECHANIC_MANAGE_FORBIDDEN");

  const [current] = await getDb()
    .select(mechanicColumns)
    .from(mechanics)
    .where(and(eq(mechanics.id, mechanicId), eq(mechanics.outletId, outletId)))
    .limit(1);
  if (!current) throw notFound("MECHANIC_NOT_FOUND");

  if (input.userId !== undefined && input.userId !== null && input.userId !== current.userId) {
    const [user] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1);
    if (!user) throw notFound("USER_NOT_FOUND");
    await assertUserUnlinked(input.userId, mechanicId);
  }

  const changedFields: string[] = [];
  if (input.name !== undefined && input.name !== current.name) changedFields.push("name");
  if (input.phone !== undefined && input.phone !== current.phone) changedFields.push("phone");
  if (input.userId !== undefined && input.userId !== current.userId) changedFields.push("userId");
  if (input.isActive !== undefined && input.isActive !== current.isActive)
    changedFields.push("isActive");

  if (changedFields.length === 0) return toMechanic(current);

  const deactivating = input.isActive === false && current.isActive;
  await getDb().transaction(async (tx) => {
    await tx
      .update(mechanics)
      .set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.phone === undefined ? {} : { phone: input.phone }),
        ...(input.userId === undefined ? {} : { userId: input.userId }),
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        updatedAt: new Date(),
      })
      .where(eq(mechanics.id, mechanicId));
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: deactivating ? "mechanic.deactivate" : "mechanic.update",
      entityType: "mechanic",
      entityId: mechanicId,
      metadata: deactivating
        ? { userId: input.userId === undefined ? current.userId : input.userId }
        : { changedFields, isActive: input.isActive ?? current.isActive },
    });
  });
  return getMechanic(actor, outletId, mechanicId);
}

async function assertUserUnlinked(userId: string, exceptMechanicId?: string): Promise<void> {
  const [linked] = await getDb()
    .select({ id: mechanics.id })
    .from(mechanics)
    .where(eq(mechanics.userId, userId))
    .limit(1);
  if (linked && linked.id !== exceptMechanicId) {
    throw conflict("MECHANIC_USER_LINKED", "This user is already linked to a mechanic");
  }
}
