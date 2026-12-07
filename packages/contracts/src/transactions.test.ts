import { describe, expect, it } from "vitest";
import {
  createPaymentSchema,
  createTransactionSchema,
  transactionListQuerySchema,
  transactionListItemSchema,
  vehicleHistoryQuerySchema,
  voidTransactionSchema,
} from "./index";

const transaction = {
  customerId: crypto.randomUUID(),
  vehicleId: crypto.randomUUID(),
  items: [
    {
      lineType: "labour" as const,
      description: "Servis berkala",
      quantity: "1.000",
      unitPrice: "150000.00",
    },
  ],
};

describe("WP3 transaction contracts", () => {
  it("parses labour, part, and mixed lines with defaults", () => {
    const parsed = createTransactionSchema.parse({
      ...transaction,
      items: [
        ...transaction.items,
        {
          lineType: "part",
          partId: crypto.randomUUID(),
          quantity: "2.000",
          unitPrice: "95000.00",
        },
      ],
    });
    expect(parsed.items).toHaveLength(2);
    expect(parsed.discountAmount).toBe("0.00");
    expect(parsed.items[0]).toMatchObject({ discountAmount: "0.00" });
  });

  it("requires a reason code for any discount", () => {
    expect(() =>
      createTransactionSchema.parse({
        ...transaction,
        items: [{ ...transaction.items[0], discountAmount: "1000.00" }],
      }),
    ).toThrow();
    expect(
      createTransactionSchema.parse({
        ...transaction,
        items: [
          {
            ...transaction.items[0],
            discountAmount: "1000.00",
            overrideReasonCode: "promotion",
          },
        ],
      }).items[0],
    ).toMatchObject({ overrideReasonCode: "promotion" });
    expect(() =>
      createTransactionSchema.parse({ ...transaction, discountAmount: "1000.00" }),
    ).toThrow();
  });

  it("rejects zero quantities, unknown fields, and mixed line types", () => {
    expect(() =>
      createTransactionSchema.parse({
        ...transaction,
        items: [{ ...transaction.items[0], quantity: "0.000" }],
      }),
    ).toThrow();
    expect(() =>
      createTransactionSchema.parse({
        ...transaction,
        items: [{ ...transaction.items[0], partId: crypto.randomUUID() }],
      }),
    ).toThrow();
    expect(() => createTransactionSchema.parse({ ...transaction, subtotal: "1000.00" })).toThrow();
  });

  it("enforces cash tendered rules for payments", () => {
    expect(() => createPaymentSchema.parse({ method: "cash", amount: "1000.00" })).toThrow();
    expect(
      createPaymentSchema.parse({
        method: "cash",
        amount: "1000.00",
        tenderedAmount: "2000.00",
      }).tenderedAmount,
    ).toBe("2000.00");
    expect(() =>
      createPaymentSchema.parse({
        method: "transfer",
        amount: "1000.00",
        tenderedAmount: "2000.00",
      }),
    ).toThrow();
  });

  it("requires a ten-character void reason and validates filters", () => {
    expect(() => voidTransactionSchema.parse({ reason: "rusak" })).toThrow();
    expect(voidTransactionSchema.parse({ reason: "Salah input pelanggan" }).reason).toBe(
      "Salah input pelanggan",
    );
    expect(transactionListQuerySchema.parse({})).toEqual({
      limit: 50,
      status: "all",
      paymentStatus: "all",
    });
    expect(() =>
      transactionListQuerySchema.parse({ from: "2026-12-02", to: "2026-12-01" }),
    ).toThrow();
    expect(vehicleHistoryQuerySchema.parse({ limit: "10" }).limit).toBe(10);
  });

  it("parses a list item with exact money and status enums", () => {
    expect(
      transactionListItemSchema.parse({
        id: crypto.randomUUID(),
        invoiceNumber: "INV/202612/0001",
        createdAt: "2026-12-06T02:00:00.000Z",
        customer: { id: crypto.randomUUID(), name: "Pelanggan" },
        vehicle: { id: crypto.randomUUID(), plateNumber: "B 9001 TST", make: null, model: null },
        odometer: null,
        total: "166500.00",
        status: "final",
        paymentStatus: "unpaid",
      }).paymentStatus,
    ).toBe("unpaid");
  });
});
