import { describe, expect, it } from "vitest";
import {
  MAX_REPORT_RANGE_DAYS,
  assertReportRange,
  inclusiveDaySpan,
  jakartaRangeBounds,
} from "./date-range";

describe("report date ranges", () => {
  it("counts inclusive days", () => {
    expect(inclusiveDaySpan("2026-12-01", "2026-12-01")).toBe(1);
    expect(inclusiveDaySpan("2026-12-01", "2026-12-31")).toBe(31);
    expect(inclusiveDaySpan("2026-01-01", "2026-12-31")).toBe(365);
  });

  it("accepts 366 days and rejects 367 days", () => {
    expect(MAX_REPORT_RANGE_DAYS).toBe(366);
    expect(() => assertReportRange("2026-01-01", "2027-01-01")).not.toThrow();
    expect(() => assertReportRange("2026-01-01", "2027-01-02")).toThrow();
    try {
      assertReportRange("2026-01-01", "2027-01-02");
    } catch (error) {
      expect(error).toMatchObject({
        status: 422,
        code: "REPORT_RANGE_TOO_LARGE",
        details: { maxDays: 366, days: 367 },
      });
    }
  });

  it("fails closed on impossible dates and reversed ranges", () => {
    expect(inclusiveDaySpan("2026-02-30", "2026-03-01")).toBeNull();
    expect(() => assertReportRange("2026-02-30", "2026-03-01")).toThrow();
    expect(inclusiveDaySpan("2026-12-31", "2026-12-01")).toBeLessThan(1);
    expect(() => assertReportRange("2026-12-31", "2026-12-01")).toThrow();
  });

  it("builds inclusive Jakarta instants", () => {
    const { start, end } = jakartaRangeBounds("2026-12-01", "2026-12-07");
    expect(start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-07T16:59:59.999Z");
  });
});
