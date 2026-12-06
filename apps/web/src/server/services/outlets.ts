import { and, asc, eq, inArray } from "drizzle-orm";
import type { CreateMembershipInput, CreateOutletInput, OutletSummary } from "@workshop/contracts";
import {
  canAccessOutlet,
  canManageStaff,
  isRoleAllowedForMembership,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, outletMemberships, outlets, users } from "../db/schema";
import { provisionUser } from "../auth-users";
import { conflict, forbidden, notFound } from "../errors";

type OutletRow = {
  id: string;
  code: string;
  name: string;
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
};

const outletColumns = {
  id: outlets.id,
  code: outlets.code,
  name: outlets.name,
  taxRate: outlets.taxRate,
  taxInclusive: outlets.taxInclusive,
  isActive: outlets.isActive,
};

function toSummary(row: OutletRow): OutletSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    taxRate: row.taxRate,
    taxInclusive: row.taxInclusive,
    isActive: row.isActive,
  };
}

export async function listAccessibleOutlets(actor: Actor): Promise<OutletSummary[]> {
  const db = getDb();
  if (actor.isOwner) {
    const rows = await db
      .select(outletColumns)
      .from(outlets)
      .where(eq(outlets.isActive, true))
      .orderBy(asc(outlets.name))
      .limit(100);
    return rows.map(toSummary);
  }
  const outletIds = actor.memberships.map((membership) => membership.outletId);
  if (outletIds.length === 0) return [];
  const rows = await db
    .select(outletColumns)
    .from(outlets)
    .where(and(inArray(outlets.id, outletIds), eq(outlets.isActive, true)))
    .orderBy(asc(outlets.name))
    .limit(100);
  return rows.map(toSummary);
}

export async function getOutlet(actor: Actor, outletId: string): Promise<OutletSummary> {
  if (!canAccessOutlet(actor, outletId)) {
    throw notFound("OUTLET_NOT_FOUND");
  }
  const [row] = await getDb()
    .select(outletColumns)
    .from(outlets)
    .where(and(eq(outlets.id, outletId), eq(outlets.isActive, true)))
    .limit(1);
  if (!row) throw notFound("OUTLET_NOT_FOUND");
  return toSummary(row);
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

export type MembershipResult = {
  id: string;
  outletId: string;
  userId: string;
  role: "admin" | "cashier" | "mechanic";
};

export async function addOutletMember(
  actor: Actor,
  outletId: string,
  input: CreateMembershipInput,
): Promise<MembershipResult> {
  if (!canAccessOutlet(actor, outletId)) throw notFound("OUTLET_NOT_FOUND");
  if (!actor.isOwner && !canManageStaff(actor, outletId)) {
    throw forbidden("STAFF_MANAGE_FORBIDDEN");
  }
  if (!actor.isOwner && input.role === "admin") {
    throw forbidden("ADMIN_PROMOTION_FORBIDDEN");
  }

  const db = getDb();
  const [outlet] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.id, outletId))
    .limit(1);
  if (!outlet) throw notFound("OUTLET_NOT_FOUND");

  const staff = await resolveStaffUser(actor, outletId, input);
  if (staff.isOwner) {
    throw conflict("USER_IS_OWNER", "The Owner already has access to every outlet");
  }

  const existing = await db
    .select({
      id: outletMemberships.id,
      outletId: outletMemberships.outletId,
      userId: outletMemberships.userId,
      role: outletMemberships.role,
    })
    .from(outletMemberships)
    .where(eq(outletMemberships.userId, staff.userId))
    .limit(1);

  const current = existing[0];
  if (current) {
    if (current.outletId !== outletId) {
      throw conflict(
        "STAFF_ALREADY_ASSIGNED",
        "This staff member already belongs to another outlet",
      );
    }
    if (current.role !== input.role) {
      throw conflict("MEMBERSHIP_EXISTS", "This staff member already has a different role here");
    }
    return toMembership(current);
  }

  try {
    return await db.transaction(async (tx) => {
      const [membership] = await tx
        .insert(outletMemberships)
        .values({ outletId, userId: staff.userId, role: input.role })
        .returning({
          id: outletMemberships.id,
          outletId: outletMemberships.outletId,
          userId: outletMemberships.userId,
          role: outletMemberships.role,
        });
      if (!membership) throw new Error("Membership insert returned no row");
      await tx.insert(auditEvents).values({
        outletId,
        actorUserId: actor.userId,
        action: "membership.create",
        entityType: "outlet_membership",
        entityId: membership.id,
        metadata: { role: membership.role, userId: membership.userId },
      });
      return toMembership(membership);
    });
  } catch (error) {
    if (isPostgresError(error, "23505")) {
      throw conflict("MEMBERSHIP_EXISTS", "This staff member already belongs to this outlet");
    }
    throw error;
  }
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

function isPostgresError(error: unknown, code: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    if ("code" in current && current.code === code) return true;
    if (!("cause" in current)) return false;
    current = current.cause;
  }
  return false;
}

function toMembership(row: {
  id: string;
  outletId: string;
  userId: string;
  role: string;
}): MembershipResult {
  if (!isRoleAllowedForMembership(row.role)) {
    throw new Error("Stored membership role is invalid");
  }
  return { id: row.id, outletId: row.outletId, userId: row.userId, role: row.role };
}
