import { formatQuantity, parseQuantity } from "@workshop/domain";
import type { OutletDetail, TransactionDetail, TransactionLine } from "@workshop/contracts";
import {
  formatDateWib,
  formatIdr,
  formatTaxRate,
  PAYMENT_METHOD_LABEL,
} from "@/features/till/format";

export type PrinterWidth = "58" | "80";

export const RECEIPT_COLUMNS: Record<PrinterWidth, number> = { "58": 32, "80": 48 };

const ACCENTS: Record<string, string> = {
  á: "a",
  à: "a",
  â: "a",
  ä: "a",
  ã: "a",
  å: "a",
  é: "e",
  è: "e",
  ê: "e",
  ë: "e",
  í: "i",
  ì: "i",
  î: "i",
  ï: "i",
  ó: "o",
  ò: "o",
  ô: "o",
  ö: "o",
  õ: "o",
  ú: "u",
  ù: "u",
  û: "u",
  ü: "u",
  ç: "c",
  ñ: "n",
  ý: "y",
  ÿ: "y",
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
};

/** NFC, strip controls, de-tag brackets, transliterate accents, collapse whitespace. */
export function sanitizeReceiptText(value: string): string {
  const normalized = value.normalize("NFC");
  let output = "";
  for (const char of normalized) {
    if (char === "\n") {
      output += "\n";
      continue;
    }
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) continue;
    const replacement =
      char === "["
        ? "("
        : char === "]"
          ? ")"
          : char === "<"
            ? "("
            : char === ">"
              ? ")"
              : (ACCENTS[char] ?? char);
    output += (replacement.codePointAt(0) ?? 32) > 126 ? "?" : replacement;
  }
  return output
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function wrapText(
  value: string,
  width: number,
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  const words = sanitizeReceiptText(value).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = "";
      }
      let rest = word;
      while (rest.length > width) {
        lines.push(rest.slice(0, width));
        rest = rest.slice(width);
      }
      current = rest;
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  const lastIndex = kept.length - 1;
  const last = kept[lastIndex] ?? "";
  kept[lastIndex] = last.length >= width ? `${last.slice(0, width - 3)}...` : `${last}...`;
  return kept;
}

export function twoColumn(left: string, right: string, width: number): string[] {
  if (left.length + 1 + right.length <= width) {
    return [`${left}${" ".repeat(width - left.length - right.length)}${right}`];
  }
  const wrappedLeft = wrapText(left, width);
  const paddedRight = `${" ".repeat(Math.max(0, width - right.length))}${right}`;
  return [...wrappedLeft, paddedRight];
}

export function formatReceiptQuantity(value: string): string {
  try {
    return formatQuantity(parseQuantity(value)).replace(".", ",");
  } catch {
    return value.replace(".", ",");
  }
}

function centerLines(value: string | null | undefined, width: number): string[] {
  if (!value) return [];
  return value
    .split("\n")
    .flatMap((line) => wrapText(line, width))
    .filter(Boolean)
    .map((line) => `[C]${line}`);
}

function lineLabel(line: TransactionLine): string {
  return line.description ?? line.part?.name ?? (line.lineType === "part" ? "Sparepart" : "Jasa");
}

export type ReceiptInput = {
  outlet: Pick<OutletDetail, "name" | "receiptHeader" | "receiptFooter">;
  transaction: TransactionDetail;
  width: PrinterWidth;
};

/** Minimal customer receipt in the frozen §6.4/§6.5 order. */
export function buildReceiptLines({ outlet, transaction, width }: ReceiptInput): string[] {
  const W = RECEIPT_COLUMNS[width];
  const lines: string[] = [];
  const isVoid = transaction.status === "void";
  const anyPart = transaction.items.some((item) => item.lineType === "part");

  for (const outletLine of wrapText(outlet.name, W)) {
    lines.push(`[C]<b>${outletLine}</b>`);
  }
  lines.push(...centerLines(outlet.receiptHeader, W));
  lines.push(`[L]${"-".repeat(W)}`);

  lines.push(`[L]INVOICE ${sanitizeReceiptText(transaction.invoiceNumber)}`);
  if (isVoid) lines.push("[L]VOID");
  lines.push(`[L]${formatDateWib(transaction.createdAt)}`);
  lines.push(`[L]Pelanggan: ${sanitizeReceiptText(transaction.customer.name)}`);
  const vehicleLine = sanitizeReceiptText(
    `Kendaraan: ${transaction.vehicle.plateNumber}${
      transaction.vehicle.make || transaction.vehicle.model
        ? ` ${[transaction.vehicle.make, transaction.vehicle.model].filter(Boolean).join(" ")}`
        : ""
    }`,
  );
  for (const wrapped of wrapText(vehicleLine, W)) lines.push(`[L]${wrapped}`);
  if (transaction.odometer !== null) {
    lines.push(`[L]Odometer: ${transaction.odometer.toLocaleString("id-ID")} km`);
  }
  lines.push(`[L]${"-".repeat(W)}`);

  for (const item of transaction.items) {
    const descriptionLines = wrapText(lineLabel(item), W, 4);
    for (const description of descriptionLines) lines.push(`[L]${description}`);
    const left = `${formatReceiptQuantity(item.quantity)} x ${formatIdr(item.unitPrice)}`;
    for (const row of twoColumn(left, formatIdr(item.lineTotal), W)) {
      lines.push(`[L]${row}`);
    }
    if (item.lineType === "labour" && item.mechanic) {
      lines.push(`[L]  Mekanik: ${sanitizeReceiptText(item.mechanic.name)}`);
    }
  }

  lines.push(`[L]${"-".repeat(W)}`);
  for (const row of twoColumn("Subtotal", formatIdr(transaction.subtotal), W)) {
    lines.push(`[L]${row}`);
  }
  if (transaction.discountAmount !== "0.00" && transaction.discountAmount !== "0") {
    for (const row of twoColumn("Diskon", `-${formatIdr(transaction.discountAmount)}`, W)) {
      lines.push(`[L]${row}`);
    }
  }
  const taxLabel = `PPN ${formatTaxRate(transaction.taxRate)}%${
    transaction.taxInclusive ? " termasuk" : ""
  }`;
  for (const row of twoColumn(taxLabel, formatIdr(transaction.taxAmount), W)) {
    lines.push(`[L]${row}`);
  }

  const totalRows = twoColumn("TOTAL", formatIdr(transaction.total), W);
  for (const row of totalRows) lines.push(`[L]<b>${row}</b>`);

  lines.push("[L]Pembayaran");
  for (const payment of transaction.payments) {
    const label = PAYMENT_METHOD_LABEL[payment.method] ?? payment.method;
    const suffix = payment.voidedAt ? " (VOID)" : "";
    for (const row of twoColumn(`${label}${suffix}`, formatIdr(payment.amount), W)) {
      lines.push(`[L]${row}`);
    }
    if (payment.method === "cash" && payment.tenderedAmount !== null) {
      for (const row of twoColumn("Diterima", formatIdr(payment.tenderedAmount), W)) {
        lines.push(`[L]${row}`);
      }
    }
    if (payment.method === "cash" && payment.changeAmount !== null) {
      for (const row of twoColumn("Kembali", formatIdr(payment.changeAmount), W)) {
        lines.push(`[L]${row}`);
      }
    }
  }

  if (isVoid) {
    lines.push("[L]Tidak ada tagihan");
  } else {
    for (const row of twoColumn("Sisa tagihan", formatIdr(transaction.balance), W)) {
      lines.push(`[L]${row}`);
    }
  }

  lines.push(...centerLines(outlet.receiptFooter, W));
  if (anyPart) {
    // No stock/margin data is printed; this branch only keeps item ordering explicit.
  }
  return lines;
}

/* --------------------------------------------------------------- ESC/POS bytes */

const ESC = 0x1b;
const GS = 0x1d;

function pushText(bytes: number[], text: string): void {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    bytes.push(code <= 0xff ? code : 63);
  }
}

function encodeTaggedLine(bytes: number[], tagged: string): void {
  const alignment = tagged.startsWith("[C]") ? 1 : 0;
  const body = tagged.slice(3);
  bytes.push(ESC, 0x61, alignment);
  const segments = body.split(/(<b>|<\/b>)/);
  for (const segment of segments) {
    if (segment === "<b>") {
      bytes.push(ESC, 0x45, 0x01);
    } else if (segment === "</b>") {
      bytes.push(ESC, 0x45, 0x00);
    } else if (segment) {
      pushText(bytes, segment);
    }
  }
  bytes.push(ESC, 0x45, 0x00);
  bytes.push(0x0a);
}

/** ESC @ init, per-line alignment/bold, 20 mm feed, partial cut. No cash drawer pulse. */
export function encodeEscPos(lines: readonly string[]): Uint8Array {
  const bytes: number[] = [ESC, 0x40];
  for (const line of lines) encodeTaggedLine(bytes, line);
  bytes.push(ESC, 0x64, 0x06); // feed 6 lines (~20 mm at Font A)
  bytes.push(GS, 0x56, 0x42, 0x00); // partial cut with feed
  return Uint8Array.from(bytes);
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64Encode(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += BASE64_ALPHABET[(triple >> 18) & 0x3f];
    output += BASE64_ALPHABET[(triple >> 12) & 0x3f];
    output += b === undefined ? "=" : BASE64_ALPHABET[(triple >> 6) & 0x3f];
    output += c === undefined ? "=" : BASE64_ALPHABET[triple & 0x3f];
  }
  return output;
}

export type EscPosReceipt = {
  lines: string[];
  bytes: Uint8Array;
  base64: string;
  width: PrinterWidth;
};

export function buildReceipt(input: ReceiptInput): EscPosReceipt {
  const lines = buildReceiptLines(input);
  const bytes = encodeEscPos(lines);
  return {
    lines,
    bytes,
    base64: base64Encode(bytes),
    width: input.width,
  };
}

export function lineWidth(line: string): number {
  return line.replace(/^\[[CL]\]/, "").replace(/<\/?b>/g, "").length;
}
