import { OFFLINE_STAMP, buildLocalReceipt, receiptToText } from "@/src/printing/receipt";
import { encodeEscPos, toPrinterAscii } from "@/src/printing/escpos";
import { testReceipt } from "./helpers/fixtures";

describe("local receipt (AC14.1, DESIGN §7.6)", () => {
  it("prints 32 columns with the offline stamp and local reference", () => {
    const template = buildLocalReceipt(testReceipt());
    expect(template.columns).toBe(32);
    expect(template.rows.every((row) => row.length <= 32)).toBe(true);
    expect(template.rows.some((row) => row.includes("LOKAL-ABCDEF"))).toBe(true);
    expect(template.rows.some((row) => row.trim() === OFFLINE_STAMP)).toBe(true);
    expect(template.rows.some((row) => row.includes("TOTAL"))).toBe(true);
    expect(template.rows.some((row) => row.includes("Kembali"))).toBe(true);
  });

  it("fits the 32-character offline stamp without padding or wrapping", () => {
    const template = buildLocalReceipt(testReceipt());
    const stamps = template.rows.filter((row) => row.trim() === OFFLINE_STAMP);
    expect(stamps).toHaveLength(1);
    expect(stamps[0]).toBe(OFFLINE_STAMP);
    expect(OFFLINE_STAMP).toHaveLength(32);
  });

  it("prints the tendered cash and change from stored applied money (H7)", () => {
    const template = buildLocalReceipt(testReceipt());
    const cash = template.rows.find((row) => row.startsWith("Tunai diterima"));
    const change = template.rows.find((row) => row.startsWith("Kembali"));
    // Fixture stores 299.700 applied + 300 change, so 300.000 was tendered.
    expect(cash?.endsWith("Rp\u00a0300.000")).toBe(true);
    expect(change?.endsWith("Rp\u00a0300")).toBe(true);
  });

  it("drops the offline stamp once the server invoice number exists", () => {
    const template = buildLocalReceipt(testReceipt(), { syncedOrderNumber: "INV-2026-0001" });
    expect(template.rows.some((row) => row.trim() === OFFLINE_STAMP)).toBe(false);
    expect(template.rows.some((row) => row.includes("INV-2026-0001"))).toBe(true);
  });

  it("uses 48 columns and fits long descriptions at 80 mm", () => {
    const template = buildLocalReceipt(
      testReceipt({
        paperWidth: 80,
        lines: [
          {
            lineType: "SERVICE",
            description: "Jasa bongkar pasang kampas rem depan dan pengecekan sistem rem",
            quantity: 2,
            unitPrice: "125000",
            discountAmount: "0",
            lineTotal: "250000",
          },
        ],
        subtotal: "250000",
        discountTotal: "0",
        taxTotal: "27500",
        total: "277500",
      }),
    );
    expect(template.columns).toBe(48);
    expect(template.rows.every((row) => row.length <= 48)).toBe(true);
    expect(template.rows.some((row) => row.includes("sistem rem"))).toBe(true);
  });

  it("stamps a voided and a reprinted copy without changing figures", () => {
    const original = buildLocalReceipt(testReceipt());
    const reprint = buildLocalReceipt(testReceipt(), {
      syncedOrderNumber: "INV-1",
      isReprint: true,
    });
    const voided = buildLocalReceipt(testReceipt(), {
      syncedOrderNumber: "INV-1",
      voided: true,
    });
    expect(reprint.rows.some((row) => row.trim() === "SALINAN")).toBe(true);
    expect(voided.rows.some((row) => row.includes("DIBATALKAN"))).toBe(true);
    expect(reprint.rows).toContain(original.rows.find((row) => row.includes("299.700")));
  });

  it("stamps a blocked conflict as needing review, not as a final invoice", () => {
    const template = buildLocalReceipt(testReceipt(), { conflictPending: true });
    expect(template.rows.some((row) => row.trim() === "PERLU TINJAUAN")).toBe(true);
    expect(template.rows.some((row) => row.trim() === OFFLINE_STAMP)).toBe(true);
  });

  it("exports the same text as the preview rows", () => {
    const template = buildLocalReceipt(testReceipt());
    expect(receiptToText(template)).toBe(`${template.rows.join("\n")}\n`);
  });
});

describe("ESC/POS encoding", () => {
  it("initializes, prints every row, and cuts", () => {
    const template = buildLocalReceipt(testReceipt());
    const bytes = encodeEscPos(template);
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x1b, 0x40]);
    expect(Array.from(bytes.slice(-3))).toEqual([0x1d, 0x56, 0x00]);
    const text = new TextDecoder("ascii").decode(bytes);
    expect(text).toContain("Kampas rem depan");
    expect(text).toContain("299.700");
  });

  it("transliterates receipt punctuation the printer cannot encode", () => {
    expect(toPrinterAscii("SALINAN LOKAL — BELUM TERSINKRON")).toBe(
      "SALINAN LOKAL - BELUM TERSINKRON",
    );
    expect(toPrinterAscii("\u2212300")).toBe("-300");
    expect(toPrinterAscii("2 × 3")).toBe("2 x 3");
  });

  it("folds accented Latin letters to ASCII without emitting a question mark (H2)", () => {
    expect(toPrinterAscii("Oli Éster 5W–30")).toBe("Oli Ester 5W-30");
    expect(toPrinterAscii("Café — × 2")).toBe("Cafe - x 2");
    expect(toPrinterAscii("ÉCOLE déjà vu")).toBe("ECOLE deja vu");
    expect(toPrinterAscii("Ø 1, ß, Æ")).toBe("O 1, ss, AE");
    expect(toPrinterAscii("Jasa servis é")).not.toContain("?");
  });

  it("marks the grand total with printer emphasis (H1)", () => {
    const template = buildLocalReceipt(testReceipt());
    const bytes = Array.from(encodeEscPos(template));
    const totalRow = template.rows.find((row) => row.startsWith("TOTAL"));
    expect(totalRow).toBeDefined();
    const totalBytes = Array.from(toPrinterAscii(totalRow ?? "")).map((character) =>
      character.charCodeAt(0),
    );
    const index = bytes.findIndex(
      (value, position) =>
        value === 0x1b &&
        bytes[position + 1] === 0x45 &&
        bytes[position + 2] === 0x01 &&
        totalBytes.every((byte, offset) => bytes[position + 3 + offset] === byte),
    );
    expect(index).toBeGreaterThan(-1);
  });
});
