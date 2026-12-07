import { describe, expect, it } from "vitest";
import { formatQuantity, parseQuantity, parseSignedQuantity } from "./quantity";

describe("quantity", () => {
  it("parses unsigned quantities exactly", () => {
    expect(parseQuantity("10.125")).toBe(10_125n);
    expect(formatQuantity(10_125n)).toBe("10.125");
    expect(formatQuantity(10_000n)).toBe("10");
    expect(() => parseQuantity("-1")).toThrow();
  });

  it("parses signed on-hand balances without clamping", () => {
    expect(parseSignedQuantity("-1.000")).toBe(-1000n);
    expect(parseSignedQuantity("-0.250")).toBe(-250n);
    expect(parseSignedQuantity("0.000")).toBe(0n);
    expect(parseSignedQuantity("7.500")).toBe(7500n);
    expect(formatQuantity(parseSignedQuantity("-12.5"))).toBe("-12.5");
    expect(() => parseSignedQuantity("--1")).toThrow();
  });
});
