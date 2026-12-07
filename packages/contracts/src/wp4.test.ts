import { describe, expect, it } from "vitest";
import {
  agingQuerySchema,
  agingResponseSchema,
  createPurchaseOrderSchema,
  createSupplierInvoiceSchema,
  createSupplierSchema,
  recordSupplierPaymentSchema,
  supplierListQuerySchema,
  updateSupplierSchema,
} from "./index";

const uuid = "00000000-0000-4000-8000-000000000001";
const uuid2 = "00000000-0000-4000-8000-000000000002";

describe("WP4 supplier contracts", () => {
  it("trims input and treats blank optional contact fields as null", () => {
    const parsed = createSupplierSchema.parse({
      name: "  Sumber Teknik  ",
      phone: "",
      email: "",
      contactName: "  Budi  ",
    });
    expect(parsed).toEqual({
      name: "Sumber Teknik",
      phone: null,
      email: null,
      contactName: "Budi",
    });
  });

  it("rejects unknown fields and invalid phone/email values", () => {
    expect(() => createSupplierSchema.parse({ name: "A", isActive: false })).toThrow();
    expect(() => createSupplierSchema.parse({ name: "A", phone: "abc" })).toThrow();
    expect(() => createSupplierSchema.parse({ name: "A", email: "not-an-email" })).toThrow();
    expect(() => updateSupplierSchema.parse({})).toThrow();
    expect(updateSupplierSchema.parse({ name: "B" })).toEqual({ name: "B" });
  });

  it("defaults the supplier status filter to active", () => {
    expect(supplierListQuerySchema.parse({})).toEqual({ limit: 50, status: "active" });
  });
});

describe("WP4 purchase order contracts", () => {
  it("rejects duplicate parts, zero quantities, and client totals", () => {
    const lines = [{ partId: uuid, quantityOrdered: "1.000", unitCost: "10.00" }];
    expect(createPurchaseOrderSchema.parse({ supplierId: uuid, lines }).lines).toHaveLength(1);
    expect(() =>
      createPurchaseOrderSchema.parse({
        supplierId: uuid,
        lines: [...lines, { ...lines[0], unitCost: "11.00" }],
      }),
    ).toThrow();
    expect(() =>
      createPurchaseOrderSchema.parse({
        supplierId: uuid,
        lines: [{ partId: uuid, quantityOrdered: "0.000", unitCost: "10.00" }],
      }),
    ).toThrow();
    expect(() =>
      createPurchaseOrderSchema.parse({ supplierId: uuid, lines, total: "10.00" }),
    ).toThrow();
  });
});

describe("WP4 payable contracts", () => {
  it("rejects a due date before the invoice date and invalid invoice numbers", () => {
    expect(() =>
      createSupplierInvoiceSchema.parse({
        supplierId: uuid,
        purchaseOrderId: uuid2,
        invoiceNumber: "SUP/001",
        issuedAt: "2026-12-07",
        dueDate: "2026-12-06",
        total: "100.00",
      }),
    ).toThrow();
    expect(() =>
      createSupplierInvoiceSchema.parse({
        supplierId: uuid,
        purchaseOrderId: uuid2,
        invoiceNumber: "/bad",
        dueDate: "2026-12-31",
        total: "100.00",
      }),
    ).toThrow();
  });

  it("accepts only the frozen supplier payment methods and positive amounts", () => {
    for (const method of ["cash", "transfer", "qris", "debit", "credit"]) {
      expect(recordSupplierPaymentSchema.parse({ amount: "1.00", method }).method).toBe(method);
    }
    expect(() =>
      recordSupplierPaymentSchema.parse({ amount: "0.00", method: "transfer" }),
    ).toThrow();
    expect(() => recordSupplierPaymentSchema.parse({ amount: "1.00", method: "cheque" })).toThrow();
  });

  it("requires exactly five aging buckets in the response", () => {
    const bucket = (name: string) => ({
      bucket: name,
      payableCount: 0,
      total: "0.00",
      outstanding: "0.00",
    });
    const response = {
      data: {
        asOf: "2026-12-07",
        currency: "IDR",
        totalPayables: 0,
        totalOutstanding: "0.00",
        buckets: [
          bucket("current"),
          bucket("overdue_1_30"),
          bucket("overdue_31_60"),
          bucket("overdue_61_90"),
          bucket("overdue_90_plus"),
        ],
        payables: [],
      },
    };
    expect(agingResponseSchema.parse(response).data.buckets).toHaveLength(5);
    expect(() => agingResponseSchema.parse({ data: { ...response.data, buckets: [] } })).toThrow();
    expect(agingQuerySchema.parse({})).toEqual({ limit: 50, bucket: "all" });
  });
});
