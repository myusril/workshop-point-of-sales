import { roundHalfUpDiv } from "./money";

export type TaxInput = {
  /** Net or gross subtotal in cents, depending on `inclusive`. */
  subtotal: bigint;
  /** Percentage string such as "11.00". */
  ratePercent: string;
  /** Gross prices when true, net prices plus tax when false. */
  inclusive: boolean;
};

export type TaxResult = {
  net: bigint;
  tax: bigint;
  total: bigint;
};

const RATE_PATTERN = /^\d{1,3}(\.\d{1,2})?$/;

/** Convert a percentage string into basis points: "11.00" -> 1100n. */
export function rateToBasisPoints(ratePercent: string): bigint {
  if (!RATE_PATTERN.test(ratePercent)) {
    throw new Error("Invalid tax rate");
  }
  const [whole = "0", fraction = ""] = ratePercent.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/**
 * Calculate tax exactly. Exclusive: tax is added to the subtotal.
 * Inclusive: the subtotal already contains tax and is split out.
 */
export function calculateTax({ subtotal, ratePercent, inclusive }: TaxInput): TaxResult {
  if (subtotal < 0n) {
    throw new Error("Subtotal must not be negative");
  }
  const basisPoints = rateToBasisPoints(ratePercent);

  if (inclusive) {
    const tax = roundHalfUpDiv(subtotal * basisPoints, 10_000n + basisPoints);
    return { net: subtotal - tax, tax, total: subtotal };
  }

  const tax = roundHalfUpDiv(subtotal * basisPoints, 10_000n);
  return { net: subtotal, tax, total: subtotal + tax };
}

export type LineTotalInput = {
  /** Quantity in thousandths, e.g. 1500n for 1.5. */
  quantity: bigint;
  /** Unit price in cents. */
  unitPrice: bigint;
  /** Absolute discount in cents. */
  discount?: bigint;
};

export function calculateLineTotal({ quantity, unitPrice, discount = 0n }: LineTotalInput): bigint {
  if (quantity <= 0n) {
    throw new Error("Quantity must be positive");
  }
  if (unitPrice < 0n || discount < 0n) {
    throw new Error("Price and discount must not be negative");
  }
  const gross = roundHalfUpDiv(quantity * unitPrice, 1000n);
  const total = gross - discount;
  return total < 0n ? 0n : total;
}
