import { describe, expect, it } from "vitest";
import {
  dailySalesQuerySchema,
  mechanicWorkloadQuerySchema,
  payablesAgingReportQuerySchema,
  reportSlugSchema,
  stockQuerySchema,
  voidLogQuerySchema,
} from "./reports";

const outletId = "00000000-0000-4000-8000-000000000001";
const otherId = "00000000-0000-4000-8000-000000000002";
const range = { outletId, from: "2026-12-01", to: "2026-12-31" };

describe("WP5 report queries", () => {
  it("accepts only the six frozen report slugs", () => {
    expect(reportSlugSchema.parse("daily-sales")).toBe("daily-sales");
    expect(() => reportSlugSchema.parse("profit")).toThrow();
  });

  it("applies fixed daily sales defaults and rejects pagination fields", () => {
    expect(dailySalesQuerySchema.parse(range)).toEqual({ ...range, includeVoid: false });
    expect(() => dailySalesQuerySchema.parse({ ...range, cursor: "abc", limit: "10" })).toThrow();
  });

  it("rejects reversed ranges on the to path", () => {
    const result = dailySalesQuerySchema.safeParse({
      ...range,
      from: "2026-12-31",
      to: "2026-12-01",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["to"]);
    }
  });

  it("defaults workload pagination and includeVoid", () => {
    expect(mechanicWorkloadQuerySchema.parse(range)).toEqual({
      ...range,
      includeVoid: false,
      limit: 50,
    });
    expect(() =>
      mechanicWorkloadQuerySchema.parse({ ...range, mechanicId: "not-a-uuid" }),
    ).toThrow();
  });

  it("keeps stock view defaults and rejects partId for on-hand rows", () => {
    expect(stockQuerySchema.parse(range)).toEqual({
      ...range,
      limit: 50,
      view: "on-hand",
      lowStock: false,
    });
    expect(() => stockQuerySchema.parse({ ...range, partId: otherId })).toThrow();
    expect(stockQuerySchema.parse({ ...range, view: "movements", partId: otherId })).toMatchObject({
      view: "movements",
      partId: otherId,
      lowStock: false,
    });
  });

  it("requires aging without a date range and defaults the bucket", () => {
    expect(payablesAgingReportQuerySchema.parse({ outletId })).toEqual({
      outletId,
      limit: 50,
      bucket: "all",
    });
    expect(() => payablesAgingReportQuerySchema.parse({ ...range })).toThrow();
    expect(() =>
      payablesAgingReportQuerySchema.parse({ outletId, bucket: "overdue_100" }),
    ).toThrow();
  });

  it("requires a date range for the void log and rejects unknown params", () => {
    expect(voidLogQuerySchema.parse(range)).toEqual({ ...range, limit: 50 });
    expect(() => voidLogQuerySchema.parse({ outletId })).toThrow();
    expect(() => voidLogQuerySchema.parse({ ...range, sort: "total" })).toThrow();
  });

  it("fails closed on impossible calendar dates", () => {
    expect(() => voidLogQuerySchema.parse({ ...range, from: "2026-02-30" })).toThrow();
    expect(() => voidLogQuerySchema.parse({ ...range, to: "2026-04-31" })).toThrow();
  });
});
