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

export type TransactionLineInput = {
  /** Quantity in thousandths. */
  quantity: bigint;
  /** Unit price in cents. */
  unitPrice: bigint;
  /** Absolute line discount in cents. */
  discount?: bigint;
};

export type TransactionLineTotals = {
  gross: bigint;
  discount: bigint;
  total: bigint;
};

export type TransactionTotalsInput = {
  lines: readonly TransactionLineInput[];
  /** Header-level discount in cents. */
  transactionDiscount?: bigint;
  ratePercent: string;
  inclusive: boolean;
};

export type TransactionTotalsResult = {
  lines: TransactionLineTotals[];
  subtotal: bigint;
  lineDiscountTotal: bigint;
  transactionDiscount: bigint;
  discountAmount: bigint;
  netSubtotal: bigint;
  taxAmount: bigint;
  total: bigint;
};

/**
 * Transaction totals: gross line amounts, line discounts, one header discount,
 * tax once on the net subtotal, half-up at the documented boundary.
 */
export function calculateTransactionTotals({
  lines,
  transactionDiscount = 0n,
  ratePercent,
  inclusive,
}: TransactionTotalsInput): TransactionTotalsResult {
  if (lines.length === 0) {
    throw new Error("A transaction needs at least one line");
  }
  if (transactionDiscount < 0n) {
    throw new Error("Transaction discount must not be negative");
  }

  let subtotal = 0n;
  let lineDiscountTotal = 0n;
  const lineTotals = lines.map((line) => {
    const discount = line.discount ?? 0n;
    if (line.quantity <= 0n) throw new Error("Quantity must be positive");
    if (line.unitPrice < 0n || discount < 0n) {
      throw new Error("Price and discount must not be negative");
    }
    const gross = roundHalfUpDiv(line.quantity * line.unitPrice, 1000n);
    if (discount > gross) throw new Error("Line discount exceeds the line gross amount");
    subtotal += gross;
    lineDiscountTotal += discount;
    return { gross, discount, total: gross - discount };
  });

  if (transactionDiscount > subtotal - lineDiscountTotal) {
    throw new Error("Transaction discount exceeds the discounted subtotal");
  }
  const discountAmount = lineDiscountTotal + transactionDiscount;
  const netSubtotal = subtotal - discountAmount;
  const tax = calculateTax({ subtotal: netSubtotal, ratePercent, inclusive });

  return {
    lines: lineTotals,
    subtotal,
    lineDiscountTotal,
    transactionDiscount,
    discountAmount,
    netSubtotal,
    taxAmount: tax.tax,
    total: inclusive ? netSubtotal : netSubtotal + tax.tax,
  };
}
