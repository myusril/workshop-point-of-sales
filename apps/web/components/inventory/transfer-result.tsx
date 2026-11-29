import type { StockTransfer, StockTransferLeg } from "@workshop-pos/contracts";
import Link from "next/link";

import { formatStockQuantity } from "@/lib/format";

interface TransferLegSummaryProps {
  label: string;
  leg: StockTransferLeg;
}

/** One side of a transfer, always named explicitly; never a combined total. */
export function TransferLegSummary({ label, leg }: TransferLegSummaryProps) {
  return (
    <section
      className="bo-transfer-leg-summary"
      aria-label={`${label}: ${leg.outletName}`}
    >
      <p className="bo-transfer-leg-summary__label">{label}</p>
      <p className="bo-transfer-leg-summary__outlet">{leg.outletName}</p>
      <p className="bo-transfer-leg-summary__product">
        {leg.productName} <span className="bo-cell-mono">{leg.sku}</span>
      </p>
      <p className="bo-transfer-leg-summary__stock">
        Stok {formatStockQuantity(leg.quantityBefore)} →{" "}
        {formatStockQuantity(leg.quantityAfter)} {leg.unit}
      </p>
    </section>
  );
}

interface TransferResultCardProps {
  transfer: StockTransfer;
}

/**
 * Server-confirmed result: the shared reference and both ledger consequences.
 * A replay says so explicitly, because it writes no second ledger pair.
 */
export function TransferResultCard({ transfer }: TransferResultCardProps) {
  return (
    <div className="bo-transfer-result" role="status" aria-live="polite">
      <p className="bo-transfer-result__title">
        {transfer.replayed
          ? "Transfer ini sudah tercatat sebelumnya."
          : "Transfer tercatat."}
      </p>
      <p className="bo-transfer-result__copy">
        Referensi{" "}
        <Link
          className="bo-transfer-code"
          href={`/inventory/transfers/${transfer.id}`}
        >
          {transfer.code}
        </Link>
        .{" "}
        {transfer.replayed
          ? "Isi permintaan sama dengan transfer yang sudah tercatat, jadi tidak ada baris buku besar tambahan."
          : "Dua baris buku besar dibuat dan stok kedua outlet diperbarui."}
      </p>
      <div className="bo-transfer-result__legs">
        <TransferLegSummary label="Dari outlet" leg={transfer.source} />
        <TransferLegSummary label="Ke outlet" leg={transfer.destination} />
      </div>
      <p className="bo-field__hint">
        Transfer bukan penjualan: tidak ada nota, pembayaran, pajak, atau
        pendapatan yang dibuat.
      </p>
    </div>
  );
}
