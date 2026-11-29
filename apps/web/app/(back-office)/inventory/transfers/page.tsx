import { AuthError, can, type AuthContext } from "@workshop-pos/auth";
import {
  stockTransferQuerySchema,
  type StockTransferListResponse,
  type StockTransferOptions,
  type StockTransferQuery,
} from "@workshop-pos/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import {
  listStockTransfers,
  listTransferOptions,
} from "@/app/api/v1/inventory/transfers/_lib/transfer-service";
import { PageHeader } from "@/components/back-office/page-header";
import { Pagination } from "@/components/back-office/pagination";
import { EmptyState, ErrorState } from "@/components/back-office/state-block";
import { TableSkeleton } from "@/components/back-office/table-skeleton";
import { TransferForm } from "@/components/inventory/transfer-form";
import { TransferTable } from "@/components/inventory/transfer-table";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getAuthRuntime,
  getSessionPayload,
  requirePageAuthContext,
} from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Transfer stok — Workshop POS",
};

export const dynamic = "force-dynamic";

interface TransferPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(
  value: string | string[] | undefined,
): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function TransferPage({ searchParams }: TransferPageProps) {
  const params = await searchParams;
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);

  if (!can(session.user.role, "manage_stock")) forbidden();

  const parsedQuery = stockTransferQuerySchema.safeParse({
    page: firstValue(params.page) || undefined,
    pageSize: firstValue(params.pageSize) || undefined,
  });
  const query: StockTransferQuery = parsedQuery.success
    ? parsedQuery.data
    : stockTransferQuerySchema.parse({});

  return (
    <main className="bo-page">
      <PageHeader
        title="Transfer stok"
        description="Pindahkan stok antar-outlet dengan satu keputusan Pemilik/Admin. Kedua outlet selalu disebut eksplisit, dan transfer tidak pernah menjadi penjualan atau pendapatan."
        backLink={{ href: "/inventory", label: "Kembali ke buku besar stok" }}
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
        <Suspense
          fallback={
            <div className="bo-stack">
              <TransferFormSkeleton />
              <TableSkeleton
                label="Memuat riwayat transfer…"
                testId="transfer-list-loading"
              />
            </div>
          }
        >
          <TransferData authContext={authContext} query={query} />
        </Suspense>
      </div>
    </main>
  );
}

interface TransferDataProps {
  authContext: AuthContext;
  query: StockTransferQuery;
}

/** Mirrors the transfer form geometry instead of a fake table. */
function TransferFormSkeleton() {
  return (
    <div
      className="bo-panel"
      role="status"
      aria-busy="true"
      data-testid="transfer-form-loading"
    >
      <div className="bo-panel__header">
        <h2 className="bo-panel__title">Memuat pilihan outlet dan produk…</h2>
      </div>
      <div className="bo-panel__body">
        <div className="bo-transfer-route" aria-hidden="true">
          <div className="bo-transfer-leg">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="bo-transfer-route__arrow" />
          <div className="bo-transfer-leg">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
        <div
          className="bo-form-grid bo-form-grid--wide bo-field--spaced"
          aria-hidden="true"
        >
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}

async function TransferData({ authContext, query }: TransferDataProps) {
  const db = getAuthRuntime().db;

  const [optionsResult, listResult] = await Promise.allSettled([
    listTransferOptions(db, authContext),
    listStockTransfers(db, authContext, query),
  ]);

  if (optionsResult.status === "rejected") {
    const reason = optionsResult.reason;
    return (
      <section className="bo-panel" aria-labelledby="transfer-form-error-title">
        <div className="bo-panel__header">
          <h2 className="bo-panel__title" id="transfer-form-error-title">
            Formulir transfer
          </h2>
        </div>
        <div className="bo-panel__body">
          <ErrorState
            title="Pilihan transfer gagal dimuat."
            actions={
              <Link
                className={buttonVariants({ variant: "secondary" })}
                href="/inventory/transfers"
              >
                Coba lagi
              </Link>
            }
          >
            {reason instanceof AuthError
              ? reason.message
              : "Data outlet dan produk gagal dimuat. Periksa koneksi, lalu coba lagi."}{" "}
            Formulir tidak ditampilkan agar tidak menyesatkan, dan tidak ada
            stok yang diubah.
          </ErrorState>
        </div>
      </section>
    );
  }

  const options: StockTransferOptions = optionsResult.value;
  const activeOutlets = options.outlets.filter((outlet) => outlet.isActive);
  const canManageOutlets = can(authContext.user.role, "manage_outlets");
  // D-16: with one active outlet, an Owner may still transfer out of a
  // deactivated source. Admin needs two active outlets.
  const canTransfer =
    activeOutlets.length >= 2 ||
    (authContext.user.role === "OWNER" &&
      activeOutlets.length >= 1 &&
      options.outlets.some((outlet) => !outlet.isActive));
  const list: StockTransferListResponse | null =
    listResult.status === "fulfilled" ? listResult.value : null;
  const listError =
    listResult.status === "rejected"
      ? listResult.reason instanceof AuthError
        ? listResult.reason.message
        : "Riwayat transfer gagal dimuat. Periksa koneksi, lalu coba lagi."
      : null;

  return (
    <>
      {!canTransfer ? (
        <section className="bo-panel" aria-labelledby="transfer-setup-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-setup-title">
              Transfer stok
            </h2>
          </div>
          <div className="bo-panel__body">
            <EmptyState
              title="Transfer membutuhkan minimal dua outlet aktif."
              actions={
                canManageOutlets ? (
                  <Link
                    className={buttonVariants({ variant: "primary" })}
                    href="/outlets"
                  >
                    Buka Pengaturan outlet
                  </Link>
                ) : undefined
              }
            >
              {canManageOutlets
                ? "Aktifkan outlet tujuan terlebih dahulu. Transfer hanya berjalan antar-outlet aktif dan tidak membuat outlet atau produk otomatis."
                : "Minta Pemilik mengaktifkan outlet tujuan terlebih dahulu. Transfer hanya berjalan antar-outlet aktif dan tidak membuat outlet atau produk otomatis."}
            </EmptyState>
          </div>
        </section>
      ) : options.products.length === 0 ? (
        <section className="bo-panel" aria-labelledby="transfer-products-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-products-title">
              Transfer stok
            </h2>
          </div>
          <div className="bo-panel__body">
            <EmptyState
              title="Belum ada produk untuk ditransfer."
              actions={
                <Link
                  className={buttonVariants({ variant: "primary" })}
                  href="/catalog"
                >
                  Buka Produk &amp; Jasa
                </Link>
              }
            >
              Tambahkan produk di outlet sumber dan produk yang sudah ada di
              outlet tujuan. Transfer tidak menyalin atau membuat produk.
            </EmptyState>
          </div>
        </section>
      ) : (
        <section className="bo-panel" aria-labelledby="transfer-form-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="transfer-form-title">
              Buat transfer
            </h2>
            <span className="bo-panel__meta">Pemilik atau Admin</span>
          </div>
          <TransferForm options={options} />
        </section>
      )}

      <section className="bo-panel" aria-labelledby="transfer-list-title">
        <div className="bo-panel__header">
          <h2 className="bo-panel__title" id="transfer-list-title">
            Riwayat transfer
          </h2>
          {list ? <span className="bo-panel__meta">{list.total} transfer</span> : null}
        </div>

        {listError ? (
          <div className="bo-panel__body">
            <ErrorState
              title="Riwayat transfer gagal dimuat."
              actions={
                <Link
                  className={buttonVariants({ variant: "secondary" })}
                  href="/inventory/transfers"
                >
                  Coba lagi
                </Link>
              }
            >
              {listError} Daftar tidak ditampilkan agar tidak menyesatkan.
            </ErrorState>
          </div>
        ) : list ? (
          <>
            <TransferTable
              transfers={list.items}
              empty={
                <div className="bo-panel__body">
                  <EmptyState title="Belum ada transfer.">
                    Transfer yang dicatat Pemilik atau Admin akan muncul di sini
                    dengan kedua outlet dan referensi buku besar yang sama.
                  </EmptyState>
                </div>
              }
            />
            {list.items.length > 0 ? (
              <Pagination
                page={list.page}
                pageSize={list.pageSize}
                total={list.total}
                totalPages={list.totalPages}
                basePath="/inventory/transfers"
                query={{}}
                label="transfer"
              />
            ) : null}
          </>
        ) : null}
      </section>
    </>
  );
}
