import { describe, expect, it } from "vitest";
import { calculatePurchaseOrderLineTotal, calculatePurchaseOrderLineTotalCents } from "./money";

describe("purchase order line totals", () => {
  it("multiplies quantity thousandths by money cents with half-up rounding", () => {
    expect(calculatePurchaseOrderLineTotal("4.000", "65000.00")).toBe("260000.00");
    expect(calculatePurchaseOrderLineTotal("10.000", "35000.00")).toBe("350000.00");
    // 0.500 × 0.01 = 0.5 cents, half-up to 1 cent.
    expect(calculatePurchaseOrderLineTotal("0.500", "0.01")).toBe("0.01");
    expect(calculatePurchaseOrderLineTotalCents("0.500", "0.01")).toBe(1n);
    // 0.001 × 0.50 = 0.05 cents, below the half-up boundary.
    expect(calculatePurchaseOrderLineTotal("0.001", "0.50")).toBe("0.00");
  });

  it("returns zero for a zero unit cost and never uses floats", () => {
    expect(calculatePurchaseOrderLineTotal("7.500", "0.00")).toBe("0.00");
    expect(calculatePurchaseOrderLineTotal("0.001", "0.49")).toBe("0.00");
  });

  it("rejects malformed quantities and money", () => {
    expect(() => calculatePurchaseOrderLineTotal("one", "10.00")).toThrow();
    expect(() => calculatePurchaseOrderLineTotal("1.000", "1.234")).toThrow();
  });
});
