import { describe, expect, it } from "vitest";
import { bucketForDaysOverdue, daysOverdueBetween, jakartaToday } from "./aging";

describe("aging date math", () => {
  it("resolves the Jakarta calendar day across midnight", () => {
    expect(jakartaToday(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
    expect(jakartaToday(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
  });

  it("computes signed whole days across year and month boundaries", () => {
    expect(daysOverdueBetween("2027-01-01", "2026-12-31")).toBe(1);
    expect(daysOverdueBetween("2026-12-01", "2026-11-30")).toBe(1);
    expect(daysOverdueBetween("2028-03-01", "2028-02-29")).toBe(1);
    expect(daysOverdueBetween("2026-12-07", "2026-12-07")).toBe(0);
    expect(daysOverdueBetween("2026-12-07", "2026-12-12")).toBe(-5);
  });

  it("maps every bucket boundary exactly", () => {
    expect(bucketForDaysOverdue(-1)).toBe("current");
    expect(bucketForDaysOverdue(0)).toBe("current");
    expect(bucketForDaysOverdue(1)).toBe("overdue_1_30");
    expect(bucketForDaysOverdue(30)).toBe("overdue_1_30");
    expect(bucketForDaysOverdue(31)).toBe("overdue_31_60");
    expect(bucketForDaysOverdue(60)).toBe("overdue_31_60");
    expect(bucketForDaysOverdue(61)).toBe("overdue_61_90");
    expect(bucketForDaysOverdue(90)).toBe("overdue_61_90");
    expect(bucketForDaysOverdue(91)).toBe("overdue_90_plus");
  });
});
