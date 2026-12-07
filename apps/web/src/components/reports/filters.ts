import { uuidSchema } from "@workshop/contracts";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;
export const MAX_REPORT_RANGE_DAYS = 366;

const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Current calendar date in Asia/Jakarta as YYYY-MM-DD. */
export function jakartaToday(): string {
  const parts = jakartaDateFormatter.formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function currentJakartaMonth(): { from: string; to: string } {
  const today = jakartaToday();
  return { from: `${today.slice(0, 8)}01`, to: today };
}

function validDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function inclusiveDaySpan(from: string, to: string): number | null {
  const start = DATE_PATTERN.exec(from);
  const end = DATE_PATTERN.exec(to);
  if (!start || !end) return null;
  const startUtc = Date.UTC(Number(start[1]), Number(start[2]) - 1, Number(start[3]));
  const endUtc = Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3]));
  return Math.round((endUtc - startUtc) / DAY_MS) + 1;
}

export type ReportRangeSelection = {
  from: string;
  to: string;
  invalid: boolean;
};

/**
 * UI-side validation mirrors the frozen API bounds. Invalid URL input falls
 * back to the current Jakarta month instead of sending an unbounded query.
 */
export function parseReportRange(params: {
  from?: string | string[];
  to?: string | string[];
}): ReportRangeSelection {
  const fallback = currentJakartaMonth();
  const rawFrom = typeof params.from === "string" ? params.from.trim() : "";
  const rawTo = typeof params.to === "string" ? params.to.trim() : "";
  if (!rawFrom && !rawTo) return { ...fallback, invalid: false };

  const from = rawFrom || fallback.from;
  const to = rawTo || fallback.to;
  if (!validDate(from) || !validDate(to)) return { ...fallback, invalid: true };
  const days = inclusiveDaySpan(from, to);
  if (days === null || days < 1 || days > MAX_REPORT_RANGE_DAYS) {
    return { ...fallback, invalid: true };
  }
  return { from, to, invalid: false };
}

export type ReportOutletSelection = { outletId: string; invalid: boolean };

/**
 * Owners may choose any active outlet or "all". Staff have no selector, but an
 * explicit outlet in a direct URL is still passed to the server guard so it
 * returns the frozen 403/404 instead of silently switching scope.
 */
export function resolveReportOutlet(
  value: string | string[] | undefined,
  context: { isOwner: boolean; activeOutletId: string | null },
): ReportOutletSelection {
  const active = context.activeOutletId ?? "";
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return { outletId: active, invalid: false };
  if (raw === "all") return { outletId: "all", invalid: false };
  if (uuidSchema.safeParse(raw).success) return { outletId: raw, invalid: false };
  return { outletId: active, invalid: true };
}

export function readBooleanParam(value: string | string[] | undefined): {
  value: boolean;
  invalid: boolean;
} {
  if (value === undefined || value === "") return { value: false, invalid: false };
  if (value === "true") return { value: true, invalid: false };
  if (value === "false") return { value: false, invalid: false };
  return { value: false, invalid: true };
}

export function readEnumParam<T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
): { value: T; invalid: boolean } {
  if (value === undefined || value === "") return { value: fallback, invalid: false };
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return { value: value as T, invalid: false };
  }
  return { value: fallback, invalid: true };
}

export function readUuidParam(value: string | string[] | undefined): {
  value: string;
  invalid: boolean;
} {
  if (value === undefined || value === "") return { value: "", invalid: false };
  if (typeof value === "string" && uuidSchema.safeParse(value).success) {
    return { value, invalid: false };
  }
  return { value: "", invalid: true };
}

/** Builds a URL without empty query values. */
export function buildReportHref(
  path: string,
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
