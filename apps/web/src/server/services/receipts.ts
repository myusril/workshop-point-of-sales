import { createElement } from "react";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { TransactionDetail } from "@workshop/contracts";
import { canRequestTransactionReceipt, parseMoney, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { forbidden } from "../errors";
import { resolveActiveOutlet } from "./outlet-scope";
import { loadFinancialDetail } from "./transactions";

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica", color: "#1e293b" },
  header: {
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    paddingBottom: 8,
  },
  outletName: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: "#64748b" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  title: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  void: { fontSize: 16, fontFamily: "Helvetica-Bold", color: "#b91c1c" },
  section: { marginTop: 12 },
  row: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 3,
  },
  headRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#94a3b8",
    paddingVertical: 3,
  },
  desc: { flexGrow: 1, paddingRight: 6 },
  qty: { width: 40, textAlign: "right" },
  money: { width: 78, textAlign: "right" },
  totalRow: { flexDirection: "row", justifyContent: "flex-end", paddingVertical: 2 },
  totalLabel: { width: 120, textAlign: "right", paddingRight: 8 },
  totalValue: { width: 90, textAlign: "right" },
  bold: { fontFamily: "Helvetica-Bold" },
  footer: { marginTop: 18, borderTopWidth: 0.5, borderTopColor: "#cbd5e1", paddingTop: 6 },
});

const METHOD_LABELS: Record<string, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
  debit: "Debit",
  credit: "Kredit",
};

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const TIME_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatIdr(value: string): string {
  const cents = parseMoney(value);
  const whole = cents / 100n;
  const fraction = cents % 100n;
  const digits = fraction === 0n ? 0 : 2;
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  }).format(Number(whole) + Number(fraction) / 100);
  return `Rp ${formatted}`;
}

type TextNode = ReactElement;
const PdfText = Text as unknown as ComponentType<{ style?: object; children?: ReactNode }>;

function text(content: string, style?: object, key?: string): TextNode {
  return createElement(PdfText, { style, key }, content);
}

function row(
  key: string,
  description: string,
  quantity: string,
  unitPrice: string,
  discount: string,
  lineTotal: string,
  extra?: string,
): TextNode {
  return createElement(
    View,
    { style: styles.row, key },
    createElement(
      View,
      { style: styles.desc },
      text(description),
      ...(extra ? [text(extra, { ...styles.muted, fontSize: 8 })] : []),
    ),
    text(quantity, styles.qty),
    text(formatIdr(unitPrice), styles.money),
    text(discount === "0.00" ? "-" : formatIdr(discount), styles.money),
    text(formatIdr(lineTotal), styles.money),
  );
}

function totalLine(label: string, value: string, bold = false, key?: string): TextNode {
  return createElement(
    View,
    { style: styles.totalRow, key },
    text(label, { ...styles.totalLabel, ...(bold ? styles.bold : {}) }),
    text(value, { ...styles.totalValue, ...(bold ? styles.bold : {}) }),
  );
}

function buildDocument(
  detail: TransactionDetail,
  outlet: { name: string; receiptHeader: string | null; receiptFooter: string | null },
) {
  const voided = detail.status === "void";
  const header = outlet.receiptHeader?.trim();
  const footer = outlet.receiptFooter?.trim();
  const vehicleLabel = [detail.vehicle.plateNumber, detail.vehicle.make, detail.vehicle.model]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  const itemRows = detail.items.map((item, index) => {
    const extra =
      item.lineType === "labour" && item.mechanic ? `Mekanik: ${item.mechanic.name}` : undefined;
    return row(
      item.id,
      item.description ?? item.part?.name ?? `Baris ${index + 1}`,
      item.quantity,
      item.unitPrice,
      item.discountAmount,
      item.lineTotal,
      extra,
    );
  });

  const paymentRows = detail.payments.map((payment) => {
    const lines: TextNode[] = [
      createElement(
        View,
        { style: styles.totalRow, key: `${payment.id}-main` },
        text(
          `${METHOD_LABELS[payment.method] ?? payment.method}${payment.voidedAt ? " · VOID" : ""}`,
          styles.totalLabel,
        ),
        text(formatIdr(payment.amount), styles.totalValue),
      ),
    ];
    if (
      payment.method === "cash" &&
      !payment.voidedAt &&
      payment.tenderedAmount &&
      payment.changeAmount
    ) {
      lines.push(
        createElement(
          View,
          { style: styles.totalRow, key: `${payment.id}-cash` },
          text("Diterima / Kembali", { ...styles.totalLabel, ...styles.muted, fontSize: 8 }),
          text(`${formatIdr(payment.tenderedAmount)} / ${formatIdr(payment.changeAmount)}`, {
            ...styles.totalValue,
            ...styles.muted,
            fontSize: 8,
          }),
        ),
      );
    }
    return lines;
  });

  return createElement(
    Document,
    null,
    createElement(
      Page,
      { size: "A4", style: styles.page },
      createElement(
        View,
        { style: styles.header },
        text(outlet.name, styles.outletName),
        ...(header ? [text(header, styles.muted)] : []),
        createElement(
          View,
          { style: styles.titleRow },
          text("INVOICE", styles.title),
          voided ? text("VOID", styles.void) : text(detail.invoiceNumber),
        ),
        createElement(
          View,
          { style: styles.titleRow },
          text(
            `${DATE_FORMAT.format(new Date(detail.createdAt))} · ${TIME_FORMAT.format(new Date(detail.createdAt))} WIB`,
            styles.muted,
          ),
          text(detail.invoiceNumber, styles.muted),
        ),
      ),
      createElement(
        View,
        { style: styles.section },
        text(detail.customer.name, styles.bold),
        text(vehicleLabel, styles.muted),
      ),
      createElement(
        View,
        { style: styles.section },
        createElement(
          View,
          { style: styles.headRow },
          text("Deskripsi", styles.desc),
          text("Qty", styles.qty),
          text("Harga", styles.money),
          text("Diskon", styles.money),
          text("Jumlah", styles.money),
        ),
        ...itemRows,
      ),
      createElement(
        View,
        { style: styles.section },
        totalLine("Subtotal", formatIdr(detail.subtotal)),
        ...(detail.discountAmount !== "0.00"
          ? [totalLine("Diskon", `-${formatIdr(detail.discountAmount)}`)]
          : []),
        totalLine(
          `Pajak (${detail.taxRate}%${detail.taxInclusive ? ", termasuk" : ""})`,
          formatIdr(detail.taxAmount),
        ),
        totalLine("Total", formatIdr(detail.total), true),
      ),
      ...(paymentRows.length
        ? [
            createElement(
              View,
              { style: styles.section },
              text("Pembayaran", styles.bold),
              ...paymentRows.flat(),
            ),
          ]
        : []),
      createElement(
        View,
        { style: styles.section },
        totalLine("Sisa tagihan", voided ? "Tidak ada tagihan" : formatIdr(detail.balance), true),
        ...(voided && detail.refundMethod
          ? [totalLine("Pengembalian", METHOD_LABELS[detail.refundMethod] ?? detail.refundMethod)]
          : []),
      ),
      ...(footer
        ? [createElement(View, { style: styles.footer }, text(footer, styles.muted))]
        : []),
    ),
  );
}

export async function renderTransactionReceipt(
  actor: Actor,
  outletId: string,
  transactionId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const outlet = await resolveActiveOutlet(actor, outletId);
  if (!canRequestTransactionReceipt(actor, outletId)) {
    throw forbidden("RECEIPT_FORBIDDEN");
  }
  const detail = await loadFinancialDetail(getDb(), outletId, transactionId, actor);
  const buffer = await renderToBuffer(buildDocument(detail, outlet));
  const filename = `${detail.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
  return { buffer, filename };
}
