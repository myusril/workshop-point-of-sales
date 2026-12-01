import type { DailySalesReport } from "@workshop-pos/contracts";
import Link from "next/link";

import { formatIdr } from "@/lib/format";

/**
 * Operational strip for the orders list (Meja v6): today's sales, paid
 * transactions, unpaid work, and the average ticket. A failed report renders
 * em dashes and an explicit message; it never fabricates Rp 0.
 */
export function OrdersOpsStrip({
  report,
  error,
}: {
  report: DailySalesReport | null;
  error: string | null;
}) {
  const figures = report?.totals.figures;
  const counts = report?.totals.countsByStatus;
  const unpaid = counts
    ? counts.DRAFT + counts.ESTIMATED + counts.APPROVED + counts.IN_PROGRESS + counts.COMPLETED
    : null;
  const netSales = figures ? BigInt(figures.netSales) : null;
  const average =
    figures && figures.orderCount > 0 && netSales !== null
      ? netSales / BigInt(figures.orderCount)
      : null;
  const items = [
    { label: "Penjualan hari ini", value: netSales === null ? "—" : formatIdr(netSales) },
    { label: "Transaksi dibayar", value: figures ? String(figures.orderCount) : "—" },
    { label: "Belum lunas", value: unpaid === null ? "—" : String(unpaid) },
    { label: "Rata-rata", value: average === null ? "—" : formatIdr(average) },
  ];
  return (
    <section aria-label="Ringkasan operasional hari ini" className="bo-stack">
      <dl className="bo-summary bo-summary--ops">
        {items.map((item) => (
          <div key={item.label} className="bo-summary__item">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
      {error ? (
        <p className="bo-field__hint" role="status">
          {error}{" "}
          <Link className="bo-back-link" href="/orders">
            Coba lagi
          </Link>
        </p>
      ) : null}
    </section>
  );
}
