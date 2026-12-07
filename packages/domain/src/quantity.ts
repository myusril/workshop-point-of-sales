/**
 * Quantity arithmetic. Quantities are stored as a bigint count of thousandths
 * (numeric(14,3) in PostgreSQL).
 */

export const QUANTITY_SCALE = 1000n;

const QUANTITY_PATTERN = /^\d{1,11}(\.\d{1,3})?$/;

export function parseQuantity(value: string): bigint {
  if (!QUANTITY_PATTERN.test(value)) {
    throw new Error("Invalid quantity value");
  }
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole) * QUANTITY_SCALE + BigInt(fraction.padEnd(3, "0"));
}

export function formatQuantity(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / QUANTITY_SCALE;
  const fraction = absolute % QUANTITY_SCALE;
  const trimmed = fraction.toString().padStart(3, "0").replace(/0+$/, "");
  const result = trimmed ? `${whole}.${trimmed}` : `${whole}`;
  return negative ? `-${result}` : result;
}

/** Format thousandths with exactly three decimals for API snapshots. */
export function formatQuantityFixed(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / QUANTITY_SCALE;
  const fraction = absolute % QUANTITY_SCALE;
  return `${negative ? "-" : ""}${whole}.${fraction.toString().padStart(3, "0")}`;
}

export function isPositiveQuantity(value: bigint): boolean {
  return value > 0n;
}

const SIGNED_QUANTITY_PATTERN = /^-?\d{1,11}(\.\d{1,3})?$/;

/** Parse a signed on-hand quantity, including a negative override balance. */
export function parseSignedQuantity(value: string): bigint {
  if (!SIGNED_QUANTITY_PATTERN.test(value)) {
    throw new Error("Invalid quantity value");
  }
  const negative = value.startsWith("-");
  return negative ? -parseQuantity(value.slice(1)) : parseQuantity(value);
}
