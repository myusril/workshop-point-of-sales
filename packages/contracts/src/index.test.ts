import { describe, expect, it } from "vitest";
import {
  createCustomerSchema,
  createMembershipSchema,
  createOutletSchema,
  createPartSchema,
  createVehicleSchema,
  IMPORT_HEADERS,
  importIssueSchema,
  listQuerySchema,
  moneySchema,
  quantitySchema,
  signedQuantitySchema,
  stockAdjustmentInputSchema,
  updateMembershipSchema,
  updateVehicleSchema,
} from "./index";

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

  it("rejects unknown fields and empty updates", () => {
    expect(() => updateMembershipSchema.parse({ role: "admin", extra: true })).toThrow();
    expect(() => updateMembershipSchema.parse({})).toThrow();
    expect(() => updateVehicleSchema.parse({ customerId: crypto.randomUUID() })).toThrow();
  });

  it("accepts decimal strings only for money and quantity", () => {
    expect(moneySchema.parse("1250000.50")).toBe("1250000.50");
    expect(moneySchema.parse("0")).toBe("0");
    for (const bad of ["01", "1.234", "-1", "1,000", "1e3", ""]) {
      expect(moneySchema.safeParse(bad).success).toBe(false);
    }
    expect(quantitySchema.parse("10.125")).toBe("10.125");
    expect(quantitySchema.safeParse("-1").success).toBe(false);
    expect(signedQuantitySchema.parse("-1.5")).toBe("-1.5");
    expect(signedQuantitySchema.safeParse("0.000").success).toBe(false);
    expect(signedQuantitySchema.safeParse("-0").success).toBe(false);
  });

  it("coerces and bounds list pagination", () => {
    expect(listQuerySchema.parse({})).toEqual({ limit: 50 });
    expect(listQuerySchema.parse({ limit: "1", q: "  budi  " })).toEqual({
      limit: 1,
      q: "budi",
    });
    expect(listQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
  });

  it("clears optional customer fields from empty form text", () => {
    expect(
      createCustomerSchema.parse({
        name: "Budi",
        phone: "081234567890",
        email: "",
        address: "",
      }),
    ).toEqual({ name: "Budi", phone: "081234567890", email: undefined, address: null });
  });

  it("requires full part financial fields and a reason for adjustments", () => {
    expect(
      createPartSchema.parse({
        sku: "OLI-01",
        name: "Oli",
        unit: "pcs",
        costPrice: "1.00",
        sellingPrice: "2.00",
      }),
    ).toMatchObject({ sku: "OLI-01" });
    expect(() =>
      stockAdjustmentInputSchema.parse({
        partId: crypto.randomUUID(),
        quantityDelta: "1",
        unitCost: "0",
        reason: "ada ",
      }),
    ).toThrow();
  });

  it("requires a customer for manual vehicle creation", () => {
    expect(() => createVehicleSchema.parse({ plateNumber: "B 1234 ABC" })).toThrow();
  });

  it("freezes the import headers", () => {
    expect(IMPORT_HEADERS.Pelanggan).toEqual(["nama*", "telepon*", "email", "alamat"]);
    expect(IMPORT_HEADERS.Sparepart).toHaveLength(7);
  });

  it("validates import issues without leaking optional values", () => {
    expect(
      importIssueSchema.parse({
        sheet: "Pelanggan",
        row: 2,
        column: "telepon*",
        severity: "error",
        code: "INVALID_PHONE",
        message: "Telepon tidak valid",
      }),
    ).toMatchObject({ row: 2 });
    expect(
      importIssueSchema.safeParse({
        sheet: "Mixed",
        row: 2,
        column: "",
        severity: "error",
        code: "REQUIRED",
        message: "Wajib diisi",
      }).success,
    ).toBe(false);
  });
});
