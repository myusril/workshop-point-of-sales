export const ROLES = ["owner", "admin", "cashier", "mechanic"] as const;
export type Role = (typeof ROLES)[number];

export const OUTLET_ROLES = ["admin", "cashier", "mechanic"] as const;
export type OutletRole = (typeof OUTLET_ROLES)[number];

export type Membership = {
  outletId: string;
  role: OutletRole;
};

export type Actor = {
  userId: string;
  isOwner: boolean;
  memberships: readonly Membership[];
};

export function membershipFor(actor: Actor, outletId: string): Membership | undefined {
  return actor.memberships.find((membership) => membership.outletId === outletId);
}

/** Owners reach every outlet; staff reach only assigned outlets. */
export function canAccessOutlet(actor: Actor, outletId: string): boolean {
  return actor.isOwner || membershipFor(actor, outletId) !== undefined;
}

export function hasOutletRole(
  actor: Actor,
  outletId: string,
  roles: readonly OutletRole[],
): boolean {
  if (actor.isOwner) return true;
  const membership = membershipFor(actor, outletId);
  return membership !== undefined && roles.includes(membership.role);
}

export function canManageOutlet(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canManageStaff(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canVoid(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canRecordPayments(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function isRoleAllowedForMembership(role: string): role is OutletRole {
  return (OUTLET_ROLES as readonly string[]).includes(role);
}
