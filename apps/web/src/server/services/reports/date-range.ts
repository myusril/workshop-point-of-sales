import type { ReportRange } from "@workshop/contracts";
import { ApiError, validationFailed } from "../../errors";

export const REPORT_TIMEZONE = "Asia/Jakarta" as const;
export const MAX_REPORT_RANGE_DAYS = 366;

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

type DateParts = { year: number; month: number; day: number };

function parseDateParts(value: string): DateParts | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Inclusive calendar-day span; null when either date does not round-trip. */
export function inclusiveDaySpan(from: string, to: string): number | null {
  const start = parseDateParts(from);
  const end = parseDateParts(to);
  if (!start || !end) return null;
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endUtc - startUtc) / DAY_MS) + 1;
}

/** Fails closed on impossible dates and on ranges wider than 366 days. */
export function assertReportRange(from: string, to: string): void {
  const days = inclusiveDaySpan(from, to);
  if (days === null || days < 1) {
    throw validationFailed([{ path: "from", message: "Tanggal tidak valid" }]);
  }
  if (days > MAX_REPORT_RANGE_DAYS) {
    throw new ApiError(422, "REPORT_RANGE_TOO_LARGE", "Rentang laporan terlalu besar", {
      maxDays: MAX_REPORT_RANGE_DAYS,
      days,
    });
  }
}

/** Inclusive Jakarta range: from 00:00:00+07:00 through 23:59:59.999+07:00. */
export function jakartaRangeBounds(from: string, to: string): { start: Date; end: Date } {
  return {
    start: new Date(`${from}T00:00:00+07:00`),
    end: new Date(`${to}T23:59:59.999+07:00`),
  };
}

export function reportRange(from: string, to: string): ReportRange {
  return { from, to, timezone: REPORT_TIMEZONE };
}
