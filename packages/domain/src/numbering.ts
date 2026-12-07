export const SERVICE_INVOICE_PREFIX = "INV";
export const SERVICE_INVOICE_SEQUENCE_WIDTH = 4;
export const PURCHASE_ORDER_PREFIX = "PO";
export const PURCHASE_ORDER_SEQUENCE_WIDTH = 4;
export const GOODS_RECEIPT_PREFIX = "GR";
export const GOODS_RECEIPT_SEQUENCE_WIDTH = 2;

const PERIOD_PATTERN = /^\d{4}(0[1-9]|1[0-2])$/;

/** Returns the YYYYMM business period for an instant in Asia/Jakarta. */
export function periodForInstant(instant: Date, timeZone = "Asia/Jakarta"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(instant);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  if (!year || !month) {
    throw new Error("Unable to resolve document period");
  }
  return `${year}${month}`;
}

export type DocumentNumberInput = {
  prefix: string;
  period: string;
  sequence: number;
  width?: number;
};

export function formatDocumentNumber({
  prefix,
  period,
  sequence,
  width = 4,
}: DocumentNumberInput): string {
  if (!/^[A-Z]{2,8}$/.test(prefix)) {
    throw new Error("Invalid document prefix");
  }
  if (!PERIOD_PATTERN.test(period)) {
    throw new Error("Invalid document period");
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Sequence must be a positive integer");
  }
  if (!Number.isInteger(width) || width < 1 || width > 10) {
    throw new Error("Invalid sequence width");
  }
  return `${prefix}/${period}/${String(sequence).padStart(width, "0")}`;
}

export type GoodsReceiptNumberInput = {
  period: string;
  purchaseOrderNumber: string;
  sequence: number;
};

/**
 * Derived goods receipt number: GR/<YYYYMM>/<poNumber>/<NN>. Kept under the PO
 * row lock because document_sequences has no goods_receipt doc type.
 */
export function formatGoodsReceiptNumber({
  period,
  purchaseOrderNumber,
  sequence,
}: GoodsReceiptNumberInput): string {
  if (!PERIOD_PATTERN.test(period)) {
    throw new Error("Invalid document period");
  }
  const parsedOrder = parseDocumentNumber(purchaseOrderNumber);
  if (!parsedOrder || parsedOrder.prefix !== PURCHASE_ORDER_PREFIX) {
    throw new Error("Invalid purchase order number");
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Sequence must be a positive integer");
  }
  return `${GOODS_RECEIPT_PREFIX}/${period}/${purchaseOrderNumber}/${String(sequence).padStart(
    GOODS_RECEIPT_SEQUENCE_WIDTH,
    "0",
  )}`;
}

export type ParsedDocumentNumber = {
  prefix: string;
  period: string;
  sequence: number;
};

export function parseDocumentNumber(value: string): ParsedDocumentNumber | null {
  const match = /^([A-Z]{2,8})\/(\d{6})\/(\d{1,10})$/.exec(value);
  if (!match) return null;
  const [, prefix, period, sequence] = match;
  if (!prefix || !period || !sequence || !PERIOD_PATTERN.test(period)) return null;
  const parsedSequence = Number(sequence);
  if (!Number.isSafeInteger(parsedSequence) || parsedSequence < 1) return null;
  return { prefix, period, sequence: parsedSequence };
}
