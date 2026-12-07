import { describe, expect, it } from "vitest";
import {
  canReadAging,
  canReadPurchaseOrders,
  canReadSupplierInvoices,
  canReadSuppliers,
  canReceivePurchaseOrders,
  canRecordSupplierPayments,
  canWritePurchaseOrders,
  canWriteSupplierInvoices,
  canWriteSuppliers,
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

const checks = [
  canReadSuppliers,
  canWriteSuppliers,
  canReadPurchaseOrders,
  canWritePurchaseOrders,
  canReceivePurchaseOrders,
  canReadSupplierInvoices,
  canWriteSupplierInvoices,
  canRecordSupplierPayments,
  canReadAging,
];

describe("WP4 purchasing permissions", () => {
  it("grants the whole purchasing surface to owner and own-outlet admin", () => {
    for (const check of checks) {
      expect(check(owner, "a")).toBe(true);
      expect(check(adminA, "a")).toBe(true);
    }
  });

  it("denies cashier, mechanic, and other-outlet admin", () => {
    for (const check of checks) {
      expect(check(cashierA, "a")).toBe(false);
      expect(check(mechanicA, "a")).toBe(false);
      expect(check(adminA, "b")).toBe(false);
    }
  });
});
