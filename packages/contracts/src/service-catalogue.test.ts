import { describe, expect, it } from "vitest";
import { createServiceSchema, updateServiceSchema } from "./service-catalogue";

describe("WP9 service catalogue contracts", () => {
  it("trims names and applies create defaults", () => {
    const parsed = createServiceSchema.parse({
      name: "  Ganti Oli Mesin  ",
      defaultPrice: "250000.00",
    });
    expect(parsed).toEqual({
      name: "Ganti Oli Mesin",
      defaultPrice: "250000.00",
      isActive: true,
      sortOrder: 0,
    });
  });

  it("rejects empty or over-120 names", () => {
    expect(() => createServiceSchema.parse({ name: "   ", defaultPrice: "0" })).toThrow();
    expect(() => createServiceSchema.parse({ name: "x".repeat(121), defaultPrice: "0" })).toThrow();
  });

  it("rejects malformed and negative money", () => {
    for (const bad of ["-1.00", "1.234", "1,000", "", "01"]) {
      expect(createServiceSchema.safeParse({ name: "Servis Rem", defaultPrice: bad }).success).toBe(
        false,
      );
    }
    expect(createServiceSchema.parse({ name: "Servis Rem", defaultPrice: "0" }).defaultPrice).toBe(
      "0",
    );
  });

  it("coerces and bounds sort order", () => {
    expect(
      createServiceSchema.parse({ name: "Servis", defaultPrice: "0", sortOrder: "10" }).sortOrder,
    ).toBe(10);
    for (const bad of ["-1", "1.5", "10000"]) {
      expect(
        createServiceSchema.safeParse({ name: "Servis", defaultPrice: "0", sortOrder: bad })
          .success,
      ).toBe(false);
    }
  });

  it("rejects unknown fields and empty updates", () => {
    expect(() =>
      createServiceSchema.parse({ name: "Servis", defaultPrice: "0", outletId: "x" }),
    ).toThrow();
    expect(() => updateServiceSchema.parse({})).toThrow();
    expect(updateServiceSchema.parse({ defaultPrice: "300000.00" })).toEqual({
      defaultPrice: "300000.00",
    });
  });
});
