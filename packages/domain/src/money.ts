import { parseQuantity, QUANTITY_SCALE } from "./quantity";

/**
 * Exact IDR money arithmetic. Values are stored as a bigint count of cents
 * (scale 2) so no binary floating point ever touches an amount.
 */

export const MONEY_SCALE = 100n;

const MONEY_PATTERN = /^-?\d{1,12}(\.\d{1,2})?$/;

/** Parse a decimal money string such as "1250000.50" into cents. */
export function parseMoney(value: string): bigint {
  if (!MONEY_PATTERN.test(value)) {
    throw new Error("Invalid money value");
  }
  const negative = value.startsWith("-");
  const unsigned = negative ? value.slice(1) : value;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const cents = BigInt(whole) * MONEY_SCALE + BigInt(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

/** Format cents as a fixed 2-decimal string without thousands separators. */
export function formatMoney(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = absolute / MONEY_SCALE;
  const fraction = absolute % MONEY_SCALE;
  return `${negative ? "-" : ""}${whole}.${fraction.toString().padStart(2, "0")}`;
}

export function addMoney(...amounts: bigint[]): bigint {
  return amounts.reduce((total, amount) => total + amount, 0n);
}

export function subtractMoney(left: bigint, right: bigint): bigint {
  return left - right;
}

export function compareMoney(left: bigint, right: bigint): -1 | 0 | 1 {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function isNonNegativeMoney(value: bigint): boolean {
  return value >= 0n;
}

/** PO line total in cents: round(quantity × unitCost), half-up at the boundary. */
export function calculatePurchaseOrderLineTotalCents(quantity: string, unitCost: string): bigint {
  return roundHalfUpDiv(parseQuantity(quantity) * parseMoney(unitCost), QUANTITY_SCALE);
}

/** PO line total as a fixed 2-decimal string for display, storage, and sums. */
export function calculatePurchaseOrderLineTotal(quantity: string, unitCost: string): string {
  return formatMoney(calculatePurchaseOrderLineTotalCents(quantity, unitCost));
}

/** Round half away from zero, matching the documented half-up boundary. */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("Denominator must be positive");
  }
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}
