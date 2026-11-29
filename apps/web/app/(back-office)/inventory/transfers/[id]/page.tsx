import { AuthError, can } from "@workshop-pos/auth";
import type { StockTransfer } from "@workshop-pos/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { z } from "zod";

import { getStockTransfer } from "@/app/api/v1/inventory/transfers/_lib/transfer-service";
import { PageHeader } from "@/components/back-office/page-header";
import { ErrorState } from "@/components/back-office/state-block";
import { TransferLegSummary } from "@/components/inventory/transfer-result";
import { buttonVariants } from "@/components/ui/button";
import {
  getAuthRuntime,
  getSessionPayload,
  requirePageAuthContext,
} from "@/lib/auth/server";
import { formatStockQuantity, formatWibDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "Detail transfer — Workshop POS",
};

export const dynamic = "force-dynamic";

interface TransferDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function TransferDetailPage({
  params,
}: TransferDetailPageProps) {
  const { id } = await params;
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);

  if (!can(session.user.role, "manage_stock")) forbidden();
  if (!z.uuid().safeParse(id).success) notFound();

  let transfer: StockTransfer | null = null;
  let loadError: string | null = null;

  try {
    transfer = await getStockTransfer(getAuthRuntime().db, authContext, id);
  } catch (error) {
    if (error instanceof AuthError && error.code === "NOT_FOUND") notFound();
    loadError =
      error instanceof AuthError
        ? error.message
        : "Detail transfer gagal dimuat. Periksa koneksi, lalu coba lagi.";
  }

  if (!transfer) {
    return (
      <main className="bo-page">
        <PageHeader
          title="Detail transfer"
          backLink={{ href: "/inventory/transfers", label: "Kembali ke transfer" }}
        />
        <section className="bo-panel" aria-labelledby="transfer-detail-error-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-detail-error-title">
              Detail transfer
            </h2>
          </div>
          <div className="bo-panel__body">
            <ErrorState
              title="Detail transfer gagal dimuat."
              actions={
                <Link
                  className={buttonVariants({ variant: "secondary" })}
                  href="/inventory/transfers"
                >
                  Kembali ke daftar transfer
                </Link>
              }
            >
              {loadError} Detail dan konsekuensi buku besar tidak ditampilkan agar
              tidak menyesatkan.
            </ErrorState>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="bo-page">
      <PageHeader
        title={`Transfer ${transfer.code}`}
        description="Satu dokumen transfer menghasilkan dua baris buku besar yang berbagi referensi ini. Tidak ada penjualan, pembayaran, atau pendapatan."
        backLink={{ href: "/inventory/transfers", label: "Kembali ke transfer" }}
        actions={
          <Link
            className={buttonVariants({ variant: "secondary" })}
            href="/inventory"
          >
            Buku besar stok
          </Link>
        }
      />

      <div className="bo-stack">
        <section className="bo-panel" aria-labelledby="transfer-summary-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-summary-title">
              Ringkasan transfer
            </h2>
            <span className="bo-panel__meta">
              {formatWibDateTime(transfer.createdAt)}
            </span>
          </div>
          <div className="bo-panel__body">
            <dl className="bo-transfer-meta">
              <div className="bo-transfer-meta__item">
                <dt>Referensi</dt>
                <dd className="bo-cell-mono">{transfer.code}</dd>
              </div>
              <div className="bo-transfer-meta__item">
                <dt>Jumlah</dt>
                <dd>
                  {formatStockQuantity(transfer.quantity)} {transfer.source.unit}
                </dd>
              </div>
              <div className="bo-transfer-meta__item">
                <dt>Pelaku</dt>
                <dd>{transfer.actorName}</dd>
              </div>
              <div className="bo-transfer-meta__item">
                <dt>Referensi dokumen</dt>
                <dd>{transfer.reference ?? "—"}</dd>
              </div>
              <div className="bo-transfer-meta__item bo-transfer-meta__item--wide">
                <dt>Alasan</dt>
                <dd>{transfer.reason}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="bo-panel" aria-labelledby="transfer-ledger-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-ledger-title">
              Konsekuensi buku besar
            </h2>
            <span className="bo-panel__meta">Dua baris, satu referensi</span>
          </div>
          <div className="bo-panel__body">
            <div className="bo-transfer-result__legs">
              <TransferLegSummary label="Dari outlet" leg={transfer.source} />
              <TransferLegSummary label="Ke outlet" leg={transfer.destination} />
            </div>
            <p className="bo-field__hint bo-field--spaced">
              Stok sumber berkurang dan stok tujuan bertambah dalam satu
              transaksi. Buku besar tetap append-only: koreksi dilakukan dengan
              pergerakan baru, bukan mengubah baris ini.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
