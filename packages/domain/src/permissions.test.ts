import { describe, expect, it } from "vitest";
import { canAccessOutlet, hasOutletRole, type Actor } from "./permissions";

const owner: Actor = { userId: "u-owner", isOwner: true, memberships: [] };
const cashier: Actor = {
  userId: "u-cashier",
  isOwner: false,
  memberships: [{ outletId: "a", role: "cashier" }],
};
const adminA: Actor = {
  userId: "u-admin",
  isOwner: false,
  memberships: [{ outletId: "a", role: "admin" }],
};

describe("permissions", () => {
  it("lets an owner reach every outlet", () => {
    expect(canAccessOutlet(owner, "a")).toBe(true);
    expect(canAccessOutlet(owner, "b")).toBe(true);
    expect(canAccessOutlet(cashier, "b")).toBe(false);
  });

  it("scopes staff to their assigned outlet only", () => {
    expect(canAccessOutlet(cashier, "a")).toBe(true);
    expect(canAccessOutlet(adminA, "b")).toBe(false);
  });

  it("denies by default for unknown roles", () => {
    expect(hasOutletRole(cashier, "a", ["admin"])).toBe(false);
    expect(hasOutletRole(adminA, "a", ["admin"])).toBe(true);
    expect(hasOutletRole(adminA, "b", ["admin"])).toBe(false);
  });
});
