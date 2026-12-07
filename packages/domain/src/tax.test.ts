import { describe, expect, it } from "vitest";
import {
  calculateLineTotal,
  calculateTax,
  calculateTransactionTotals,
  rateToBasisPoints,
} from "./tax";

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

describe("calculateTransactionTotals", () => {
  it("sums gross lines, line discounts, and a header discount", () => {
    const result = calculateTransactionTotals({
      lines: [
        { quantity: 2000n, unitPrice: 150_000n, discount: 10_000n },
        { quantity: 1000n, unitPrice: 450_000n },
      ],
      transactionDiscount: 40_000n,
      ratePercent: "11.00",
      inclusive: false,
    });
    expect(result.subtotal).toBe(750_000n);
    expect(result.lineDiscountTotal).toBe(10_000n);
    expect(result.discountAmount).toBe(50_000n);
    expect(result.netSubtotal).toBe(700_000n);
    expect(result.taxAmount).toBe(77_000n);
    expect(result.total).toBe(777_000n);
    expect(result.lines[0]).toEqual({ gross: 300_000n, discount: 10_000n, total: 290_000n });
  });

  it("never changes the gross total for inclusive tax", () => {
    const result = calculateTransactionTotals({
      lines: [{ quantity: 1000n, unitPrice: 111_000n }],
      ratePercent: "11.00",
      inclusive: true,
    });
    expect(result.subtotal).toBe(111_000n);
    expect(result.netSubtotal).toBe(111_000n);
    expect(result.taxAmount).toBe(11_000n);
    expect(result.total).toBe(111_000n);
  });

  it("rounds half-up once on the net subtotal", () => {
    const result = calculateTransactionTotals({
      lines: [{ quantity: 1000n, unitPrice: 550n }],
      ratePercent: "11.00",
      inclusive: false,
    });
    expect(result.taxAmount).toBe(61n);
    expect(result.total).toBe(611n);
  });

  it("rejects out-of-range discounts and empty line sets", () => {
    expect(() =>
      calculateTransactionTotals({
        lines: [{ quantity: 1000n, unitPrice: 1000n, discount: 1001n }],
        ratePercent: "11.00",
        inclusive: false,
      }),
    ).toThrow();
    expect(() =>
      calculateTransactionTotals({
        lines: [{ quantity: 1000n, unitPrice: 1000n }],
        transactionDiscount: 1001n,
        ratePercent: "11.00",
        inclusive: false,
      }),
    ).toThrow();
    expect(() =>
      calculateTransactionTotals({ lines: [], ratePercent: "11.00", inclusive: false }),
    ).toThrow();
  });

  it("rounds a whole quantity line half-up at 0.5 cents", () => {
    // 1 unit at 0.005 is not representable as money; 3 units at 0.005 = 0.015 -> 0.02.
    const result = calculateTransactionTotals({
      lines: [{ quantity: 3000n, unitPrice: 5n }],
      ratePercent: "0",
      inclusive: false,
    });
    expect(result.subtotal).toBe(15n);
  });
});
