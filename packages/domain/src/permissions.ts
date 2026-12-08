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

/** Outlet tax/receipt settings are Owner-only; Admin has read-only access. */
export function canUpdateOutletSettings(actor: Actor): boolean {
  return actor.isOwner;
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

export function canReadCustomerPii(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canWriteCustomers(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canWriteVehicles(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canManageMechanics(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canReadMechanics(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canReadStock(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canAdjustStock(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canImportMasterData(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canImportParts(actor: Actor): boolean {
  return actor.isOwner;
}

export function canReadPartFinancials(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

/* ------------------------------------------------------- WP9 service catalogue */

/** Global service catalogue: Owner and any outlet Admin (Founder-approved). */
export function canManageServiceCatalogue(actor: Actor): boolean {
  return actor.isOwner || actor.memberships.some((membership) => membership.role === "admin");
}

/** POS read path is cashier/admin scoped to the active outlet; mechanics excluded. */
export function canReadServiceCatalogue(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

/* ---------------------------------------------------------- WP3 transactions */

export function canCreateTransaction(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canReadTransactionFinancials(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canRecordTransactionPayment(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

export function canVoidTransaction(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canRequestTransactionReceipt(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin", "cashier"]);
}

/** Owner/Admin only: stock override, price override, and discounts. */
export function canOverrideTransactionValues(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

/* ------------------------------------------------------------ WP4 purchasing */

/** The whole purchasing surface is Owner/Admin; supplier contact is PII. */
export function canReadSuppliers(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canWriteSuppliers(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canReadPurchaseOrders(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canWritePurchaseOrders(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canReceivePurchaseOrders(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canReadSupplierInvoices(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canWriteSupplierInvoices(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canRecordSupplierPayments(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

export function canReadAging(actor: Actor, outletId: string): boolean {
  return hasOutletRole(actor, outletId, ["admin"]);
}

/* --------------------------------------------------------------- WP5 reports */

export const REPORT_SLUGS = [
  "daily-sales",
  "revenue",
  "mechanic-workload",
  "stock",
  "payables-aging",
  "void-log",
] as const;
export type ReportSlug = (typeof REPORT_SLUGS)[number];

/** The WP5 report surface is deliberately narrower than the operational API. */
export const REPORT_ALLOWED_ROLES: Record<ReportSlug, readonly OutletRole[]> = {
  "daily-sales": ["admin", "cashier"],
  revenue: ["admin"],
  "mechanic-workload": ["admin", "mechanic"],
  stock: ["admin"],
  "payables-aging": ["admin"],
  "void-log": ["admin"],
};

export function canReadReport(actor: Actor, outletId: string, report: ReportSlug): boolean {
  return hasOutletRole(actor, outletId, REPORT_ALLOWED_ROLES[report]);
}
