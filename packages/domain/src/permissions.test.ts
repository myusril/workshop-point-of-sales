import { describe, expect, it } from "vitest";
import {
  canAccessOutlet,
  canAdjustStock,
  canImportMasterData,
  canImportParts,
  canManageMechanics,
  canManageServiceCatalogue,
  canReadCustomerPii,
  canReadMechanics,
  canReadPartFinancials,
  canReadServiceCatalogue,
  canReadStock,
  canWriteCustomers,
  canCreateTransaction,
  canOverrideTransactionValues,
  canReadTransactionFinancials,
  canRecordTransactionPayment,
  canRequestTransactionReceipt,
  canVoidTransaction,
  canWriteVehicles,
  hasOutletRole,
  type Actor,
} from "./permissions";

const owner: Actor = { userId: "u-owner", isOwner: true, memberships: [] };
const adminA: Actor = {
  userId: "u-admin",
  isOwner: false,
  memberships: [{ outletId: "a", role: "admin" }],
};
const cashierA: Actor = {
  userId: "u-cashier",
  isOwner: false,
  memberships: [{ outletId: "a", role: "cashier" }],
};
const mechanicA: Actor = {
  userId: "u-mechanic",
  isOwner: false,
  memberships: [{ outletId: "a", role: "mechanic" }],
};

describe("permissions", () => {
  it("lets an owner reach every outlet", () => {
    expect(canAccessOutlet(owner, "a")).toBe(true);
    expect(canAccessOutlet(owner, "b")).toBe(true);
    expect(canAccessOutlet(cashierA, "b")).toBe(false);
  });

  it("scopes staff to their assigned outlet only", () => {
    expect(canAccessOutlet(cashierA, "a")).toBe(true);
    expect(canAccessOutlet(adminA, "b")).toBe(false);
  });

  it("denies by default for unknown roles", () => {
    expect(hasOutletRole(cashierA, "a", ["admin"])).toBe(false);
    expect(hasOutletRole(adminA, "a", ["admin"])).toBe(true);
    expect(hasOutletRole(adminA, "b", ["admin"])).toBe(false);
  });

  it("keeps customer PII and writes to admin/cashier plus owner", () => {
    for (const actor of [owner, adminA, cashierA]) {
      expect(canReadCustomerPii(actor, "a")).toBe(true);
      expect(canWriteCustomers(actor, "a")).toBe(true);
      expect(canWriteVehicles(actor, "a")).toBe(true);
    }
    expect(canReadCustomerPii(mechanicA, "a")).toBe(false);
    expect(canWriteCustomers(mechanicA, "a")).toBe(false);
    expect(canWriteVehicles(mechanicA, "a")).toBe(false);
    expect(canWriteCustomers(cashierA, "b")).toBe(false);
  });

  it("restricts mechanic management to owner/admin", () => {
    expect(canManageMechanics(owner, "a")).toBe(true);
    expect(canManageMechanics(adminA, "a")).toBe(true);
    expect(canManageMechanics(cashierA, "a")).toBe(false);
    expect(canManageMechanics(mechanicA, "a")).toBe(false);
    expect(canReadMechanics(cashierA, "a")).toBe(true);
    expect(canReadMechanics(mechanicA, "a")).toBe(false);
  });

  it("denies stock reads to mechanics and stock writes to cashiers", () => {
    expect(canReadStock(owner, "a")).toBe(true);
    expect(canReadStock(adminA, "a")).toBe(true);
    expect(canReadStock(cashierA, "a")).toBe(true);
    expect(canReadStock(mechanicA, "a")).toBe(false);
    expect(canAdjustStock(adminA, "a")).toBe(true);
    expect(canAdjustStock(cashierA, "a")).toBe(false);
    expect(canAdjustStock(mechanicA, "a")).toBe(false);
  });

  it("allows imports for owner/admin and parts only for the owner", () => {
    expect(canImportMasterData(owner, "a")).toBe(true);
    expect(canImportMasterData(adminA, "a")).toBe(true);
    expect(canImportMasterData(cashierA, "a")).toBe(false);
    expect(canImportParts(owner)).toBe(true);
    expect(canImportParts(adminA)).toBe(false);
    expect(canImportParts(cashierA)).toBe(false);
  });

  it("reserves part financials for owner/admin/cashier", () => {
    expect(canReadPartFinancials(owner, "a")).toBe(true);
    expect(canReadPartFinancials(adminA, "a")).toBe(true);
    expect(canReadPartFinancials(cashierA, "a")).toBe(true);
    expect(canReadPartFinancials(mechanicA, "a")).toBe(false);
  });
});

describe("WP9 service catalogue permissions", () => {
  it("allows Owner and any outlet Admin to manage the global catalogue", () => {
    expect(canManageServiceCatalogue(owner)).toBe(true);
    expect(canManageServiceCatalogue(adminA)).toBe(true);
    expect(canManageServiceCatalogue(cashierA)).toBe(false);
    expect(canManageServiceCatalogue(mechanicA)).toBe(false);
  });

  it("scopes the POS read path to the active outlet's admin/cashier", () => {
    expect(canReadServiceCatalogue(owner, "a")).toBe(true);
    expect(canReadServiceCatalogue(adminA, "a")).toBe(true);
    expect(canReadServiceCatalogue(cashierA, "a")).toBe(true);
    expect(canReadServiceCatalogue(cashierA, "b")).toBe(false);
    expect(canReadServiceCatalogue(mechanicA, "a")).toBe(false);
  });
});

describe("WP3 transaction permissions", () => {
  it("lets owner/admin/cashier create, pay, and read transactions", () => {
    for (const actor of [owner, adminA, cashierA]) {
      expect(canCreateTransaction(actor, "a")).toBe(true);
      expect(canReadTransactionFinancials(actor, "a")).toBe(true);
      expect(canRecordTransactionPayment(actor, "a")).toBe(true);
      expect(canRequestTransactionReceipt(actor, "a")).toBe(true);
    }
    expect(canCreateTransaction(mechanicA, "a")).toBe(false);
    expect(canReadTransactionFinancials(mechanicA, "a")).toBe(false);
    expect(canRecordTransactionPayment(mechanicA, "a")).toBe(false);
    expect(canRequestTransactionReceipt(mechanicA, "a")).toBe(false);
  });

  it("reserves void and value overrides for owner/admin", () => {
    expect(canVoidTransaction(owner, "a")).toBe(true);
    expect(canVoidTransaction(adminA, "a")).toBe(true);
    expect(canVoidTransaction(cashierA, "a")).toBe(false);
    expect(canVoidTransaction(mechanicA, "a")).toBe(false);
    expect(canOverrideTransactionValues(owner, "a")).toBe(true);
    expect(canOverrideTransactionValues(adminA, "a")).toBe(true);
    expect(canOverrideTransactionValues(cashierA, "a")).toBe(false);
  });

  it("does not carry outlet access across outlets", () => {
    expect(canCreateTransaction(cashierA, "b")).toBe(false);
    expect(canVoidTransaction(adminA, "b")).toBe(false);
  });
});
