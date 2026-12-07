import type ExcelJS from "exceljs";

// eslint-disable-next-line no-control-regex -- frozen WP5 formula-safety contract
const RISKY_PREFIX = /^[\s\u0000-\u001f\u007f]*[=+\-@]/u;

/** Prefix one apostrophe when the first non-whitespace/non-control char is = + - @. */
export function preventFormulaInjection(value: string): string {
  if (value.startsWith("'")) return value; // already literal text
  return RISKY_PREFIX.test(value) ? `'${value}` : value;
}

export function setTextCell(cell: ExcelJS.Cell, value: unknown): void {
  cell.value = preventFormulaInjection(String(value ?? ""));
}

const MONEY_NUMFMT = "#,##0.00";
const QUANTITY_NUMFMT = "#,##0.000";
const DATE_NUMFMT = "dd mmm yyyy";
const TIMESTAMP_NUMFMT = "dd mmm yyyy hh:mm";

const MAX_MONEY = 1_000_000_000_000;
const MAX_QUANTITY = 100_000_000_000;

function finiteNumber(value: string, max: number, label: string): number {
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) > max) {
    throw new Error(`Invalid report ${label}`);
  }
  return number;
}

export function setMoneyCell(cell: ExcelJS.Cell, value: string | null | undefined): void {
  if (value === null || value === undefined) return;
  cell.value = finiteNumber(value, MAX_MONEY, "money value");
  cell.numFmt = MONEY_NUMFMT;
}

export function setQuantityCell(cell: ExcelJS.Cell, value: string | null | undefined): void {
  if (value === null || value === undefined) return;
  cell.value = finiteNumber(value, MAX_QUANTITY, "quantity value");
  cell.numFmt = QUANTITY_NUMFMT;
}

const DATE_PARTS = /^(\d{4})-(\d{2})-(\d{2})$/;

function dateParts(value: string): { year: number; month: number; day: number } {
  const match = DATE_PARTS.exec(value);
  if (!match) throw new Error("Invalid report date value");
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
    throw new Error("Invalid report date value");
  }
  return { year, month, day };
}

export function setDateCell(cell: ExcelJS.Cell, isoDate: string | null | undefined): void {
  if (isoDate === null || isoDate === undefined) return;
  const { year, month, day } = dateParts(isoDate);
  cell.value = new Date(Date.UTC(year, month - 1, day));
  cell.numFmt = DATE_NUMFMT;
}

const jakartaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function setTimestampCell(
  cell: ExcelJS.Cell,
  isoTimestamp: string | null | undefined,
): void {
  if (isoTimestamp === null || isoTimestamp === undefined) return;
  const instant = new Date(isoTimestamp);
  if (Number.isNaN(instant.getTime())) throw new Error("Invalid report timestamp value");
  const parts = Object.fromEntries(
    jakartaParts
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  cell.value = new Date(
    Date.UTC(
      parts.year ?? 0,
      (parts.month ?? 1) - 1,
      parts.day ?? 1,
      parts.hour ?? 0,
      parts.minute ?? 0,
    ),
  );
  cell.numFmt = TIMESTAMP_NUMFMT;
}
