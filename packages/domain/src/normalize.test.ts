import { describe, expect, it } from "vitest";
import { normalizePhone, normalizePlate, normalizeSku } from "./normalize";

describe("normalizePhone", () => {
  it.each([
    ["+62 812-3456-7890", "081234567890"],
    ["62 21 555 1234", "0215551234"],
    ["0812.3456.7890", "081234567890"],
    ["8123456789", "08123456789"],
    [" 0812 3456 7890 ", "081234567890"],
    ["+62(812)3456.7890", "081234567890"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "abc", "0812/3456", "0812", "+", "++62812345678", "0812_3456"])(
    "rejects %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it("is idempotent for every valid output", () => {
    for (const input of ["+62 812-3456-7890", "62 21 555 1234", "0812.3456.7890", "8123456789"]) {
      const once = normalizePhone(input);
      expect(once).not.toBeNull();
      expect(normalizePhone(once as string)).toBe(once);
    }
  });
});

describe("normalizePlate", () => {
  it.each([
    ["b 1234 abc", "B1234ABC"],
    ["B-1234-ABC", "B1234ABC"],
    [" b1234abc ", "B1234ABC"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizePlate(input)).toBe(expected);
  });

  it.each(["", "??", "AB", "A".repeat(13)])("rejects %j", (input) => {
    expect(normalizePlate(input)).toBeNull();
  });

  it("is idempotent", () => {
    const once = normalizePlate("b 1234 abc");
    expect(normalizePlate(once as string)).toBe(once);
  });
});

describe("normalizeSku", () => {
  it.each([
    [" oli-01 ", "OLI-01"],
    ["abc 123", "ABC 123"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeSku(input)).toBe(expected);
  });

  it("rejects empty values", () => {
    expect(normalizeSku("   ")).toBeNull();
  });

  it("is idempotent", () => {
    const once = normalizeSku(" oli-01 ");
    expect(normalizeSku(once as string)).toBe(once);
  });
});
