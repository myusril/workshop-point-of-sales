import { formatMoney, parseMoney } from "@workshop/domain";

const MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

function jakartaParts(iso: string): {
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
} | null {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  const date = new Date(parsed + JAKARTA_OFFSET_MS);
  return {
    day: String(date.getUTCDate()).padStart(2, "0"),
    month: MONTHS_ID[date.getUTCMonth()] ?? "Jan",
    year: String(date.getUTCFullYear()),
    hour: String(date.getUTCHours()).padStart(2, "0"),
    minute: String(date.getUTCMinutes()).padStart(2, "0"),
  };
}

export function formatDateWib(iso: string): string {
  const parts = jakartaParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${parts.month} ${parts.year} ${parts.hour}:${parts.minute} WIB`;
}

export function formatDateShortWib(iso: string): string {
  const parts = jakartaParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${parts.month} ${parts.year}`;
}

export function formatIdr(value: string | bigint): string {
  let cents: bigint;
  try {
    cents = typeof value === "bigint" ? value : parseMoney(value);
  } catch {
    return "Rp 0";
  }
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  const decimals = fraction === "00" ? "" : `,${fraction}`;
  return `Rp ${negative ? "-" : ""}${whole}${decimals}`;
}

export function moneyString(cents: bigint): string {
  return formatMoney(cents);
}

/** Display a tax rate without trailing fractional zeros: "11.00" → "11", "7.50" → "7.5". */
export function formatTaxRate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.includes(".")) return trimmed;
  return trimmed.replace(/0+$/, "").replace(/\.$/, "");
}

/** Local (Asia/Jakarta) ISO date, e.g. 2026-12-07. */
export function jakartaDateString(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(
    2,
    "0",
  )}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export function lastDaysRange(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  return { from: jakartaDateString(from), to: jakartaDateString(to) };
}

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: "Belum bayar",
  partial: "Sebagian",
  paid: "Lunas",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
  debit: "Debit",
  credit: "Kredit",
};

export function transactionStatusLabel(status: string): string {
  return status === "void" ? "VOID" : "Final";
}
