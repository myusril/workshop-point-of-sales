const groupFormatter = new Intl.NumberFormat("id-ID");

function splitDecimal(value: string): { integer: string; fraction: string } {
  const [integer = "", fraction = ""] = value.split(".");
  return { integer, fraction };
}

function groupInteger(integer: string): string {
  if (!/^-?\d+$/.test(integer)) return integer;
  const negative = integer.startsWith("-");
  const digits = negative ? integer.slice(1) : integer;
  const grouped = groupFormatter.format(BigInt(digits));
  return negative ? `-${grouped}` : grouped;
}

/** IDR display: no decimals unless the amount has non-zero cents. */
export function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const { integer, fraction } = splitDecimal(value);
  const cents = fraction.replace(/0+$/, "");
  return `Rp ${groupInteger(integer)}${cents ? `,${cents}` : ""}`;
}

/** Quantity display: grouped integer, up to 3 decimals, trailing zeros trimmed. */
export function formatQuantity(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const { integer, fraction } = splitDecimal(value);
  const decimals = fraction.replace(/0+$/, "").slice(0, 3);
  return `${groupInteger(integer)}${decimals ? `,${decimals}` : ""}`;
}

/** Signed quantity for the stock ledger, e.g. "+5" / "-2,5". */
export function formatSignedQuantity(value: string): string {
  const formatted = formatQuantity(value);
  return value.startsWith("-") ? formatted : `+${formatted}`;
}

export function formatNumber(value: number): string {
  return groupFormatter.format(value);
}

export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

/** Keeps the stored decimal string but removes insignificant trailing zeros for inputs. */
export function moneyInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const { integer, fraction } = splitDecimal(value);
  const cents = fraction.replace(/0+$/, "");
  return cents ? `${integer}.${cents}` : integer;
}

export function quantityInputValue(value: string | null | undefined): string {
  return moneyInputValue(value);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes)} B`;
  if (bytes < 1024 * 1024) return `${groupFormatter.format(Math.round(bytes / 102.4) / 10)} KB`;
  return `${groupFormatter.format(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`;
}
