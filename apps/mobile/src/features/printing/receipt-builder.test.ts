import type { OutletDetail, TransactionDetail } from "@workshop/contracts";
import {
  buildReceipt,
  buildReceiptLines,
  lineWidth,
  sanitizeReceiptText,
  twoColumn,
  wrapText,
} from "@/features/printing/receipt-builder";

const outlet: Pick<OutletDetail, "name" | "receiptHeader" | "receiptFooter"> = {
  name: "Bengkel Jaya",
  receiptHeader: "Jl. Contoh No. 1\nTelp 000",
  receiptFooter: "Terima kasih",
};

function transaction(overrides: Partial<TransactionDetail> = {}): TransactionDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    outletId: "22222222-2222-4222-8222-222222222222",
    invoiceNumber: "INV-202612-0001",
    status: "final",
    paymentStatus: "partial",
    createdAt: "2026-12-07T07:30:00.000Z",
    updatedAt: "2026-12-07T07:30:00.000Z",
    customer: {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Budi Santoso",
      phone: "081200000000",
      email: "budi@example.com",
      address: "Jl. Rahasia 9",
    },
    vehicle: {
      id: "44444444-4444-4444-8444-444444444444",
      plateNumber: "B 1234 XYZ",
      make: "Toyota",
      model: "Avanza",
      modelYear: 2020,
      color: "Putih",
      lastOdometer: 123456,
    },
    odometer: 123456,
    notes: "Catatan internal tidak boleh tercetak",
    subtotal: "300000.00",
    discountAmount: "0.00",
    taxRate: "11.00",
    taxInclusive: false,
    taxAmount: "33000.00",
    total: "333000.00",
    paidAmount: "200000.00",
    balance: "133000.00",
    items: [
      {
        id: "55555555-5555-4555-8555-555555555555",
        lineType: "labour",
        description: "Ganti oli",
        part: null,
        mechanic: { id: "66666666-6666-4666-8666-666666666666", name: "Andi" },
        quantity: "1",
        unitPrice: "150000.00",
        discountAmount: "0.00",
        lineTotal: "150000.00",
        unitCost: null,
      },
      {
        id: "77777777-7777-4777-8777-777777777777",
        lineType: "part",
        description: null,
        part: {
          id: "88888888-8888-4888-8888-888888888888",
          sku: "OLI-1",
          name: "Oli mesin",
          unit: "pcs",
        },
        mechanic: null,
        quantity: "2",
        unitPrice: "75000.00",
        discountAmount: "0.00",
        lineTotal: "150000.00",
        unitCost: "40000.00",
      },
    ],
    payments: [
      {
        id: "99999999-9999-4999-8999-999999999999",
        method: "cash",
        amount: "200000.00",
        tenderedAmount: "220000.00",
        changeAmount: "20000.00",
        reference: null,
        paidAt: "2026-12-07T07:31:00.000Z",
        voidedAt: null,
        voidedBy: null,
      },
    ],
    createdBy: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Kasir" },
    voidedAt: null,
    voidedBy: null,
    voidReason: null,
    refundMethod: null,
    refundReference: null,
    ...overrides,
  };
}

describe("receipt builder", () => {
  it("renders the frozen minimal order at 58 mm and never exceeds 32 columns", () => {
    const lines = buildReceiptLines({ outlet, transaction: transaction(), width: "58" });
    const joined = lines.join("\n");

    expect(lines[0]).toBe("[C]<b>Bengkel Jaya</b>");
    expect(joined).toContain("[L]INVOICE INV-202612-0001");
    expect(joined).toContain("07 Des 2026 14:30 WIB");
    expect(joined).toContain("Pelanggan: Budi Santoso");
    expect(joined).toContain("Kendaraan: B 1234 XYZ Toyota");
    expect(joined).toContain("Avanza");
    expect(joined).toContain("Mekanik: Andi");
    expect(joined).toContain("Subtotal");
    expect(joined).toContain("PPN 11%");
    expect(joined).toContain("<b>TOTAL");
    expect(joined).toContain("Tunai");
    expect(joined).toContain("Kembali");
    expect(joined).toContain("Sisa tagihan");
    expect(joined).toContain("Terima kasih");

    for (const line of lines) {
      expect(lineWidth(line)).toBeLessThanOrEqual(32);
    }
  });

  it("prints the Pembayaran header between TOTAL and the payment rows", () => {
    const lines = buildReceiptLines({ outlet, transaction: transaction(), width: "58" });
    const header = lines.indexOf("[L]Pembayaran");
    const total = lines.findIndex((line) => line.includes("<b>TOTAL"));
    const cash = lines.findIndex((line) => line.includes("Tunai"));

    expect(header).toBeGreaterThan(total);
    expect(header).toBeLessThan(cash);
  });

  it("strips only fractional trailing zeros from the tax rate", () => {
    const ten = buildReceiptLines({
      outlet,
      transaction: transaction({ taxRate: "10" }),
      width: "58",
    }).join("\n");
    expect(ten).toContain("PPN 10%");
    expect(ten).not.toContain("PPN 1%");

    const fractional = buildReceiptLines({
      outlet,
      transaction: transaction({ taxRate: "7.50" }),
      width: "58",
    }).join("\n");
    expect(fractional).toContain("PPN 7.5%");
  });

  it("uses 48 columns at 80 mm and wraps long descriptions", () => {
    const longDescription =
      "Perawatan berkala lengkap dengan penggantian filter udara dan pemeriksaan rem ".repeat(4);
    const lines = buildReceiptLines({
      outlet,
      transaction: transaction({
        items: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            lineType: "labour",
            description: longDescription,
            part: null,
            mechanic: null,
            quantity: "1",
            unitPrice: "150000.00",
            discountAmount: "0.00",
            lineTotal: "150000.00",
            unitCost: null,
          },
        ],
      }),
      width: "80",
    });

    for (const line of lines) {
      expect(lineWidth(line)).toBeLessThanOrEqual(48);
    }
    expect(lines.some((line) => line.endsWith("..."))).toBe(true);
  });

  it("prints exactly the allowed money, quantity, and payment data", () => {
    const joined = buildReceiptLines({
      outlet,
      transaction: transaction(),
      width: "58",
    }).join("\n");

    expect(joined).toContain("Rp 333.000");
    expect(joined).toContain("2 x Rp 75.000");
    expect(joined).toContain("Diterima");
    expect(joined).not.toContain("081200000000");
    expect(joined).not.toContain("budi@example.com");
    expect(joined).not.toContain("Jl. Rahasia");
    expect(joined).not.toContain("Catatan internal");
    expect(joined).not.toContain("40000");
    expect(joined).not.toContain("http");
    expect(joined).not.toContain("QR");
  });

  it("renders fractional quantities with an Indonesian decimal comma", () => {
    const joined = buildReceiptLines({
      outlet,
      transaction: transaction({
        items: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            lineType: "part",
            description: null,
            part: {
              id: "88888888-8888-4888-8888-888888888888",
              sku: "OLI-1",
              name: "Oli mesin",
              unit: "liter",
            },
            mechanic: null,
            quantity: "1.5",
            unitPrice: "75000.00",
            discountAmount: "0.00",
            lineTotal: "112500.00",
            unitCost: null,
          },
        ],
      }),
      width: "58",
    }).join("\n");

    expect(joined).toContain("1,5 x Rp 75.000");
    expect(joined).toContain("Rp 112.500");
  });

  it("marks VOID and removes the balance line", () => {
    const joined = buildReceiptLines({
      outlet,
      transaction: transaction({ status: "void", balance: "0.00" }),
      width: "58",
    }).join("\n");

    expect(joined).toContain("[L]VOID");
    expect(joined).toContain("Tidak ada tagihan");
    expect(joined).not.toContain("Sisa tagihan");
  });

  it("marks inclusive tax", () => {
    const joined = buildReceiptLines({
      outlet,
      transaction: transaction({ taxInclusive: true }),
      width: "58",
    }).join("\n");
    expect(joined).toContain("PPN 11% termasuk");
  });

  it("sanitizes tag injection and transliterates accents", () => {
    expect(sanitizeReceiptText("Café [VIP] <b>Budi</b>")).toBe("Cafe (VIP) (b)Budi(/b)");
    const joined = buildReceiptLines({
      outlet,
      transaction: transaction({
        customer: {
          id: "33333333-3333-4333-8333-333333333333",
          name: "Café [VIP] <b>",
          phone: "0812",
          email: null,
          address: null,
        },
      }),
      width: "58",
    }).join("\n");
    expect(joined).toContain("Pelanggan: Cafe (VIP) (b)");
    expect(joined).not.toContain("[VIP]");
  });

  it("encodes ESC/POS init, 20 mm feed, and a partial cut", () => {
    const receipt = buildReceipt({ outlet, transaction: transaction(), width: "58" });
    expect(Array.from(receipt.bytes.slice(0, 2))).toEqual([0x1b, 0x40]);
    expect(Array.from(receipt.bytes.slice(-7))).toEqual([0x1b, 0x64, 0x06, 0x1d, 0x56, 0x42, 0x00]);
    expect(Buffer.from(receipt.base64, "base64").equals(Buffer.from(receipt.bytes))).toBe(true);
  });

  it("wraps and hard-breaks long words", () => {
    expect(wrapText("satu dua tiga", 7)).toEqual(["satu", "dua", "tiga"]);
    expect(wrapText("ABCDEFGHIJ", 4)).toEqual(["ABCD", "EFGH", "IJ"]);
    expect(wrapText("satu dua tiga empat", 8, 2)).toEqual(["satu dua", "tiga..."]);
  });

  it("right-aligns a two-column row or moves the value to its own line", () => {
    expect(twoColumn("Subtotal", "Rp 1.000", 20)).toEqual([`Subtotal${" ".repeat(4)}Rp 1.000`]);
    const wrapped = twoColumn("Total tagihan yang sangat panjang", "Rp 1.000", 20);
    expect(wrapped).toHaveLength(3);
    expect(wrapped[2]).toBe(`${" ".repeat(12)}Rp 1.000`);
  });
});
