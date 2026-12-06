import { describe, expect, it } from "vitest";
import { calculateLineTotal, calculateTax, rateToBasisPoints } from "./tax";

describe("tax", () => {
  it("adds exclusive tax at the half-up boundary", () => {
    // 100.00 at 11% = 11.00, total 111.00
    expect(calculateTax({ subtotal: 10_000n, ratePercent: "11.00", inclusive: false })).toEqual({
      net: 10_000n,
      tax: 1_100n,
      total: 11_100n,
    });
  });

  it("splits inclusive tax without changing the total", () => {
    // 111.00 gross at 11% -> 100.00 net + 11.00 tax
    expect(calculateTax({ subtotal: 11_100n, ratePercent: "11.00", inclusive: true })).toEqual({
      net: 10_000n,
      tax: 1_100n,
      total: 11_100n,
    });
  });

  it("rounds tax half-up", () => {
    // 5.50 * 11% = 0.605 -> 0.61
    expect(calculateTax({ subtotal: 550n, ratePercent: "11.00", inclusive: false }).tax).toBe(61n);
  });

  it("handles zero tax", () => {
    expect(calculateTax({ subtotal: 9_999n, ratePercent: "0", inclusive: false })).toEqual({
      net: 9_999n,
      tax: 0n,
      total: 9_999n,
    });
  });

  it("parses rates into basis points", () => {
    expect(rateToBasisPoints("11")).toBe(1_100n);
    expect(rateToBasisPoints("11.5")).toBe(1_150n);
    expect(() => rateToBasisPoints("11.555")).toThrow();
  });

  it("calculates quantity-aware line totals", () => {
    expect(calculateLineTotal({ quantity: 1500n, unitPrice: 20_000n })).toBe(30_000n);
    expect(calculateLineTotal({ quantity: 1000n, unitPrice: 20_000n, discount: 5_000n })).toBe(
      15_000n,
    );
    expect(() => calculateLineTotal({ quantity: 0n, unitPrice: 1n })).toThrow();
  });
});
