import { and, asc, eq, gt, inArray, or, type SQL } from "drizzle-orm";
import type {
  CreateMembershipInput,
  CreateOutletInput,
  MembershipSummary,
  OutletDetail,
  OutletSummary,
  UpdateMembershipInput,
  UpdateOutletInput,
} from "@workshop/contracts";
import {
  canManageStaff,
  canUpdateOutletSettings,
  isRoleAllowedForMembership,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, outletMemberships, outlets, users } from "../db/schema";
import { provisionUser } from "../auth-users";
import { conflict, forbidden, notFound } from "../errors";
import { encodeCursor, decodeCursor, cursorDate, cursorString } from "../pagination";
import { isPostgresError } from "./postgres";
import { resolveActiveOutlet, type ActiveOutlet } from "./outlet-scope";

const outletColumns = {
  id: outlets.id,
  code: outlets.code,
  name: outlets.name,
  taxRate: outlets.taxRate,
  taxInclusive: outlets.taxInclusive,
  isActive: outlets.isActive,
};

function toSummary(row: {
  id: string;
  code: string;
  name: string;
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
}): OutletSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    taxRate: row.taxRate,
    taxInclusive: row.taxInclusive,
    isActive: row.isActive,
  };
}

function toDetail(row: ActiveOutlet): OutletDetail {
  return {
    ...toSummary(row),
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
  };
}

export async function listAccessibleOutlets(actor: Actor): Promise<OutletSummary[]> {
  const db = getDb();
  if (actor.isOwner) {
    const rows = await db
      .select(outletColumns)
      .from(outlets)
      .where(eq(outlets.isActive, true))
      .orderBy(asc(outlets.name), asc(outlets.id))
      .limit(100);
    return rows.map(toSummary);
  }
  const outletIds = actor.memberships.map((membership) => membership.outletId);
  if (outletIds.length === 0) return [];
  const rows = await db
    .select(outletColumns)
    .from(outlets)
    .where(and(inArray(outlets.id, outletIds), eq(outlets.isActive, true)))
    .orderBy(asc(outlets.name), asc(outlets.id))
    .limit(100);
  return rows.map(toSummary);
}

export async function listOutletsPage(
  actor: Actor,
  query: { cursor?: string; limit: number },
): Promise<{ data: OutletSummary[]; nextCursor?: string }> {
  const limit = query.limit;
  const conditions: SQL[] = [eq(outlets.isActive, true)];
  if (!actor.isOwner) {
    const outletIds = actor.memberships.map((membership) => membership.outletId);
    if (outletIds.length === 0) return { data: [] };
    conditions.push(inArray(outlets.id, outletIds));
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const name = cursorString(cursor.keys[0] ?? null);
    conditions.push(
      or(gt(outlets.name, name), and(eq(outlets.name, name), gt(outlets.id, cursor.id))) as SQL,
    );
  }
  const rows = await getDb()
    .select(outletColumns)
    .from(outlets)
    .where(and(...conditions))
    .orderBy(asc(outlets.name), asc(outlets.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  return {
    data: page.map(toSummary),
    ...(rows.length > limit && page.length > 0
      ? { nextCursor: encodeCursor([page[page.length - 1]!.name], page[page.length - 1]!.id) }
      : {}),
  };
}

export async function getOutlet(actor: Actor, outletId: string): Promise<OutletDetail> {
  return toDetail(await resolveActiveOutlet(actor, outletId));
}

export async function createOutlet(actor: Actor, input: CreateOutletInput): Promise<OutletSummary> {
  if (!actor.isOwner) throw forbidden("OWNER_REQUIRED");
  const db = getDb();
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(outlets)
        .values({
          code: input.code,
          name: input.name,
          taxRate: input.taxRate,
          taxInclusive: input.taxInclusive,
          receiptHeader: input.receiptHeader ?? null,
          receiptFooter: input.receiptFooter ?? null,
        })
        .returning(outletColumns);
      if (!row) throw new Error("Outlet insert returned no row");
      await tx.insert(auditEvents).values({
        outletId: row.id,
        actorUserId: actor.userId,
        action: "outlet.create",
        entityType: "outlet",
        entityId: row.id,
        metadata: { code: row.code },
      });
      return toSummary(row);
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      throw conflict("OUTLET_CODE_TAKEN", "An outlet with that code already exists");
    }
    throw error;
  }
}

export async function updateOutlet(
  actor: Actor,
  outletId: string,
  input: UpdateOutletInput,
): Promise<OutletDetail> {
  const outlet = await resolveActiveOutlet(actor, outletId);
  if (!canUpdateOutletSettings(actor)) {
    throw forbidden("OUTLET_SETTINGS_FORBIDDEN");
  }

  const changedFields: string[] = [];
  if (input.name !== undefined && input.name !== outlet.name) changedFields.push("name");
  if (input.taxRate !== undefined && input.taxRate !== outlet.taxRate)
    changedFields.push("taxRate");
  if (input.taxInclusive !== undefined && input.taxInclusive !== outlet.taxInclusive)
    changedFields.push("taxInclusive");
  if (input.receiptHeader !== undefined && input.receiptHeader !== outlet.receiptHeader)
    changedFields.push("receiptHeader");
  if (input.receiptFooter !== undefined && input.receiptFooter !== outlet.receiptFooter)
    changedFields.push("receiptFooter");

  if (changedFields.length === 0) return toDetail(outlet);

  const updated = await getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(outlets)
      .set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.taxRate === undefined ? {} : { taxRate: input.taxRate }),
        ...(input.taxInclusive === undefined ? {} : { taxInclusive: input.taxInclusive }),
        ...(input.receiptHeader === undefined ? {} : { receiptHeader: input.receiptHeader }),
        ...(input.receiptFooter === undefined ? {} : { receiptFooter: input.receiptFooter }),
        updatedAt: new Date(),
      })
      .where(eq(outlets.id, outletId))
      .returning({
        ...outletColumns,
        receiptHeader: outlets.receiptHeader,
        receiptFooter: outlets.receiptFooter,
      });
    if (!row) throw notFound("OUTLET_NOT_FOUND");
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "outlet.update",
      entityType: "outlet",
      entityId: outletId,
      metadata: { changedFields },
    });
    return row;
  });
  return toDetail(updated as ActiveOutlet);
}

export async function deactivateOutlet(
  actor: Actor,
  outletId: string,
): Promise<{ id: string; isActive: false }> {
  const outlet = await resolveActiveOutlet(actor, outletId);
  if (!actor.isOwner) throw forbidden("OWNER_REQUIRED");
  await getDb().transaction(async (tx) => {
    await tx
      .update(outlets)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(outlets.id, outletId));
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "outlet.deactivate",
      entityType: "outlet",
      entityId: outletId,
      metadata: { code: outlet.code },
    });
  });
  return { id: outletId, isActive: false };
}

type MembershipRow = {
  id: string;
  outletId: string;
  userId: string;
  role: string;
  createdAt: Date;
  userName: string;
  userEmail: string;
};

function toMembership(row: MembershipRow): MembershipSummary {
  if (!isRoleAllowedForMembership(row.role)) {
    throw new Error("Stored membership role is invalid");
  }
  return {
    id: row.id,
    outletId: row.outletId,
    userId: row.userId,
    role: row.role,
    user: { id: row.userId, name: row.userName, email: row.userEmail },
    createdAt: row.createdAt.toISOString(),
  };
}

const membershipSelection = {
  id: outletMemberships.id,
  outletId: outletMemberships.outletId,
  userId: outletMemberships.userId,
  role: outletMemberships.role,
  createdAt: outletMemberships.createdAt,
  userName: users.name,
  userEmail: users.email,
};

async function loadMembership(membershipId: string, outletId: string): Promise<MembershipRow> {
  const [row] = await getDb()
    .select(membershipSelection)
    .from(outletMemberships)
    .innerJoin(users, eq(users.id, outletMemberships.userId))
    .where(and(eq(outletMemberships.id, membershipId), eq(outletMemberships.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("MEMBERSHIP_NOT_FOUND");
  return row;
}

export async function listMembershipsPage(
  actor: Actor,
  outletId: string,
  query: { cursor?: string; limit: number },
): Promise<{ data: MembershipSummary[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!actor.isOwner && !canManageStaff(actor, outletId)) {
    throw forbidden("STAFF_MANAGE_FORBIDDEN");
  }
  const limit = query.limit;
  const conditions: SQL[] = [eq(outletMemberships.outletId, outletId)];
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        gt(outletMemberships.createdAt, createdAt),
        and(eq(outletMemberships.createdAt, createdAt), gt(outletMemberships.id, cursor.id)),
      ) as SQL,
    );
  }
  const rows = await getDb()
    .select(membershipSelection)
    .from(outletMemberships)
    .innerJoin(users, eq(users.id, outletMemberships.userId))
    .where(and(...conditions))
    .orderBy(asc(outletMemberships.createdAt), asc(outletMemberships.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toMembership),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.createdAt.toISOString()], last.id) }
      : {}),
  };
}

export async function addOutletMember(
  actor: Actor,
  outletId: string,
  input: CreateMembershipInput,
): Promise<MembershipSummary> {
  await resolveActiveOutlet(actor, outletId);
  if (!actor.isOwner && !canManageStaff(actor, outletId)) {
    throw forbidden("STAFF_MANAGE_FORBIDDEN");
  }
  if (!actor.isOwner && input.role === "admin") {
    throw forbidden("ADMIN_PROMOTION_FORBIDDEN");
  }

  const staff = await resolveStaffUser(actor, outletId, input);
  if (staff.isOwner) {
    throw conflict("USER_IS_OWNER", "The Owner already has access to every outlet");
  }

  const [current] = await getDb()
    .select({ id: outletMemberships.id, outletId: outletMemberships.outletId })
    .from(outletMemberships)
    .where(eq(outletMemberships.userId, staff.userId))
    .limit(1);
  if (current) {
    if (current.outletId !== outletId) {
      throw conflict(
        "STAFF_ALREADY_ASSIGNED",
        "This staff member already belongs to another outlet",
      );
    }
    throw conflict("MEMBERSHIP_EXISTS", "This staff member already belongs to this outlet");
  }

  try {
    const membershipId = await getDb().transaction(async (tx) => {
      const [membership] = await tx
        .insert(outletMemberships)
        .values({ outletId, userId: staff.userId, role: input.role })
        .returning({ id: outletMemberships.id });
      if (!membership) throw new Error("Membership insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "membership.create",
        entityType: "outlet_membership",
        entityId: membership.id,
        metadata: { role: input.role, userId: staff.userId },
      });
      return membership.id;
    });
    return toMembership(await loadMembership(membershipId, outletId));
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      throw conflict("MEMBERSHIP_EXISTS", "This staff member already belongs to this outlet");
    }
    throw error;
  }
}

export async function updateMembership(
  actor: Actor,
  outletId: string,
  membershipId: string,
  input: UpdateMembershipInput,
): Promise<MembershipSummary> {
  await resolveActiveOutlet(actor, outletId);
  if (!actor.isOwner && !canManageStaff(actor, outletId)) {
    throw forbidden("STAFF_MANAGE_FORBIDDEN");
  }
  const membership = await loadMembership(membershipId, outletId);
  if (membership.userId === actor.userId) {
    throw forbidden("SELF_MEMBERSHIP_FORBIDDEN");
  }
  if (!actor.isOwner && (membership.role === "admin" || input.role === "admin")) {
    throw forbidden("ADMIN_MANAGE_FORBIDDEN");
  }
  if (membership.role === input.role) return toMembership(membership);

  await getDb().transaction(async (tx) => {
    await tx
      .update(outletMemberships)
      .set({ role: input.role, updatedAt: new Date() })
      .where(eq(outletMemberships.id, membershipId));
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "membership.update",
      entityType: "outlet_membership",
      entityId: membershipId,
      metadata: { userId: membership.userId, roleFrom: membership.role, roleTo: input.role },
    });
  });
  return toMembership(await loadMembership(membershipId, outletId));
}

export async function deleteMembership(
  actor: Actor,
  outletId: string,
  membershipId: string,
): Promise<{ id: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!actor.isOwner && !canManageStaff(actor, outletId)) {
    throw forbidden("STAFF_MANAGE_FORBIDDEN");
  }
  const membership = await loadMembership(membershipId, outletId);
  if (membership.userId === actor.userId) {
    throw forbidden("SELF_MEMBERSHIP_FORBIDDEN");
  }
  if (!actor.isOwner && membership.role === "admin") {
    throw forbidden("ADMIN_MANAGE_FORBIDDEN");
  }
  await getDb().transaction(async (tx) => {
    await tx.delete(outletMemberships).where(eq(outletMemberships.id, membershipId));
    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "membership.delete",
      entityType: "outlet_membership",
      entityId: membershipId,
      metadata: { userId: membership.userId, role: membership.role },
    });
  });
  return { id: membershipId };
}

async function resolveStaffUser(
  actor: Actor,
  outletId: string,
  input: CreateMembershipInput,
): Promise<{ userId: string; isOwner: boolean }> {
  const db = getDb();
  if (input.userId) {
    const [user] = await db
      .select({ id: users.id, isOwner: users.isOwner })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1);
    if (!user) throw notFound("USER_NOT_FOUND");
    return { userId: user.id, isOwner: user.isOwner };
  }

  if (!input.email || !input.password) {
    throw notFound("USER_NOT_FOUND");
  }

  const email = input.email.trim().toLowerCase();
  const result = await provisionUser({
    email,
    name: input.name ?? email.split("@")[0] ?? "Staff",
    password: input.password,
  });
  if (!result.created) {
    const [user] = await db
      .select({ id: users.id, isOwner: users.isOwner })
      .from(users)
      .where(eq(users.id, result.userId))
      .limit(1);
    if (!user) throw notFound("USER_NOT_FOUND");
    return { userId: user.id, isOwner: user.isOwner };
  }

  await db.insert(auditEvents).values({
    outletId,
    actorUserId: actor.userId,
    action: "user.create",
    entityType: "user",
    entityId: result.userId,
    metadata: { source: "staff-membership" },
  });
  return { userId: result.userId, isOwner: result.isOwner };
}
