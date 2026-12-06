import { describe, expect, it } from "vitest";
import { formatMoney, parseMoney, roundHalfUpDiv } from "./money";

describe("money", () => {
  it("parses and formats exact decimal strings", () => {
    expect(parseMoney("1250000.50")).toBe(125_000_050n);
    expect(parseMoney("0.05")).toBe(5n);
    expect(formatMoney(125_000_050n)).toBe("1250000.50");
    expect(formatMoney(-5n)).toBe("-0.05");
  });

  it("rejects malformed and over-precise values", () => {
    expect(() => parseMoney("1.234")).toThrow();
    expect(() => parseMoney("1e6")).toThrow();
    expect(() => parseMoney("")).toThrow();
  });

  it("rounds half away from zero", () => {
    expect(roundHalfUpDiv(5n, 10n)).toBe(1n);
    expect(roundHalfUpDiv(4n, 10n)).toBe(0n);
    expect(roundHalfUpDiv(-5n, 10n)).toBe(-1n);
  });
});
