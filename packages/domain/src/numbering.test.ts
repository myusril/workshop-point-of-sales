import { describe, expect, it } from "vitest";
import {
  SERVICE_INVOICE_PREFIX,
  formatDocumentNumber,
  parseDocumentNumber,
  periodForInstant,
} from "./numbering";

describe("numbering", () => {
  it("formats invoice numbers per outlet month", () => {
    expect(formatDocumentNumber({ prefix: "INV", period: "202612", sequence: 7 })).toBe(
      "INV/202612/0007",
    );
  });

  it("round-trips a valid number", () => {
    expect(parseDocumentNumber("INV/202612/0042")).toEqual({
      prefix: "INV",
      period: "202612",
      sequence: 42,
    });
    expect(parseDocumentNumber("INV/202613/0001")).toBeNull();
    expect(parseDocumentNumber("invoice")).toBeNull();
  });

  it("rejects non-positive sequences", () => {
    expect(() => formatDocumentNumber({ prefix: "INV", period: "202612", sequence: 0 })).toThrow();
  });

  it("resolves the Jakarta business month", () => {
    // 2026-11-30T18:00:00Z is 2026-12-01 01:00 in Asia/Jakarta.
    expect(periodForInstant(new Date("2026-11-30T18:00:00Z"))).toBe("202612");
    expect(periodForInstant(new Date("2026-11-30T16:59:59Z"))).toBe("202611");
  });
});

describe("service invoices", () => {
  it("uses the frozen INV prefix and grows past 9999 naturally", () => {
    expect(SERVICE_INVOICE_PREFIX).toBe("INV");
    expect(
      formatDocumentNumber({
        prefix: SERVICE_INVOICE_PREFIX,
        period: "202612",
        sequence: 10_000,
      }),
    ).toBe("INV/202612/10000");
  });
});
