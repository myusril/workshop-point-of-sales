import { describe, expect, it } from "vitest";
import { REPORT_SLUGS, canReadReport, type Actor, type ReportSlug } from "./permissions";

const outletA = "00000000-0000-4000-8000-000000000001";
const outletB = "00000000-0000-4000-8000-000000000002";

function actor(isOwner: boolean, role: "admin" | "cashier" | "mechanic"): Actor {
  return {
    userId: "00000000-0000-4000-8000-000000000009",
    isOwner,
    memberships: isOwner ? [] : [{ outletId: outletA, role }],
  };
}

const expected: Record<ReportSlug, { admin: boolean; cashier: boolean; mechanic: boolean }> = {
  "daily-sales": { admin: true, cashier: true, mechanic: false },
  revenue: { admin: true, cashier: false, mechanic: false },
  "mechanic-workload": { admin: true, cashier: false, mechanic: true },
  stock: { admin: true, cashier: false, mechanic: false },
  "payables-aging": { admin: true, cashier: false, mechanic: false },
  "void-log": { admin: true, cashier: false, mechanic: false },
};

describe("report role matrix", () => {
  it("covers exactly the six frozen reports", () => {
    expect([...REPORT_SLUGS].sort()).toEqual(Object.keys(expected).sort());
  });

  it("matches every role for its own outlet", () => {
    for (const report of REPORT_SLUGS) {
      expect(canReadReport(actor(false, "admin"), outletA, report)).toBe(expected[report].admin);
      expect(canReadReport(actor(false, "cashier"), outletA, report)).toBe(
        expected[report].cashier,
      );
      expect(canReadReport(actor(false, "mechanic"), outletA, report)).toBe(
        expected[report].mechanic,
      );
    }
  });

  it("lets the Owner read every report and denies other outlets to staff", () => {
    const owner = actor(true, "admin");
    for (const report of REPORT_SLUGS) {
      expect(canReadReport(owner, outletA, report)).toBe(true);
      expect(canReadReport(owner, outletB, report)).toBe(true);
      expect(canReadReport(actor(false, "admin"), outletB, report)).toBe(false);
    }
  });
});
