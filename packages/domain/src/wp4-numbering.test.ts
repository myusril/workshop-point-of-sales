import { describe, expect, it } from "vitest";
import {
  PURCHASE_ORDER_PREFIX,
  GOODS_RECEIPT_PREFIX,
  formatDocumentNumber,
  formatGoodsReceiptNumber,
  periodForInstant,
} from "./numbering";

describe("purchase order numbering", () => {
  it("uses the frozen PO prefix and 4-digit width", () => {
    expect(PURCHASE_ORDER_PREFIX).toBe("PO");
    expect(
      formatDocumentNumber({ prefix: PURCHASE_ORDER_PREFIX, period: "202612", sequence: 1 }),
    ).toBe("PO/202612/0001");
    expect(
      formatDocumentNumber({ prefix: PURCHASE_ORDER_PREFIX, period: "202612", sequence: 10_000 }),
    ).toBe("PO/202612/10000");
  });

  it("resolves the Jakarta month at the 16:59:59Z / 17:00:00Z boundary", () => {
    expect(periodForInstant(new Date("2026-12-31T16:59:59Z"))).toBe("202612");
    expect(periodForInstant(new Date("2026-12-31T17:00:00Z"))).toBe("202701");
  });
});

describe("derived goods receipt numbering", () => {
  it("embeds the period, PO number, and a 2-digit sequence", () => {
    expect(GOODS_RECEIPT_PREFIX).toBe("GR");
    expect(
      formatGoodsReceiptNumber({
        period: "202612",
        purchaseOrderNumber: "PO/202612/0001",
        sequence: 1,
      }),
    ).toBe("GR/202612/PO/202612/0001/01");
  });

  it("grows past 99 without losing uniqueness", () => {
    expect(
      formatGoodsReceiptNumber({
        period: "202612",
        purchaseOrderNumber: "PO/202612/0001",
        sequence: 100,
      }),
    ).toBe("GR/202612/PO/202612/0001/100");
  });

  it("rejects invalid PO numbers, periods, and sequences", () => {
    const base = { period: "202612", purchaseOrderNumber: "PO/202612/0001", sequence: 1 };
    expect(() =>
      formatGoodsReceiptNumber({ ...base, purchaseOrderNumber: "GR/202612/0001" }),
    ).toThrow();
    expect(() => formatGoodsReceiptNumber({ ...base, purchaseOrderNumber: "PO/202612" })).toThrow();
    expect(() => formatGoodsReceiptNumber({ ...base, period: "202613" })).toThrow();
    expect(() => formatGoodsReceiptNumber({ ...base, sequence: 0 })).toThrow();
  });
});
