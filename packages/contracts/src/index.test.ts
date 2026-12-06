import { describe, expect, it } from "vitest";
import { createMembershipSchema, createOutletSchema } from "./index";

describe("contracts", () => {
  it("normalises outlet input", () => {
    const parsed = createOutletSchema.parse({ code: "JKT-01", name: "  Jakarta  " });
    expect(parsed.name).toBe("Jakarta");
    expect(parsed.taxRate).toBe("11.00");
    expect(parsed.taxInclusive).toBe(false);
  });

  it("rejects invalid outlet codes", () => {
    expect(() => createOutletSchema.parse({ code: "jkt 01", name: "Jakarta" })).toThrow();
  });

  it("rejects tax rates above 100", () => {
    expect(() =>
      createOutletSchema.parse({ code: "JKT-01", name: "Jakarta", taxRate: "150" }),
    ).toThrow();
    expect(() =>
      createOutletSchema.parse({ code: "JKT-01", name: "Jakarta", taxRate: "100.01" }),
    ).toThrow();
    expect(
      createOutletSchema.parse({ code: "JKT-01", name: "Jakarta", taxRate: "100" }).taxRate,
    ).toBe("100");
  });

  it("requires either a user id or a new staff account", () => {
    expect(() => createMembershipSchema.parse({ role: "cashier" })).toThrow();
    expect(() =>
      createMembershipSchema.parse({ role: "cashier", email: "staff@example.com" }),
    ).toThrow();
    expect(
      createMembershipSchema.parse({
        role: "cashier",
        email: "staff@example.com",
        password: "a-long-demo-password",
      }),
    ).toMatchObject({ role: "cashier" });
  });
});
