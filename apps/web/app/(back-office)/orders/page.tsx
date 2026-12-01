import { can, isAuthError, type AuthContext } from "@workshop-pos/auth";
import {
  orderListQuerySchema,
  reportRangeQuerySchema,
  type OrderListQuery,
} from "@workshop-pos/contracts";
import { todayBusinessDate } from "@workshop-pos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/back-office/page-header";
import { Pagination } from "@/components/back-office/pagination";
import { EmptyState, ErrorState } from "@/components/back-office/state-block";
import { TableSkeleton } from "@/components/back-office/table-skeleton";
import { OrderFilter } from "@/components/orders/order-filter";
import { OrdersOpsStrip } from "@/components/orders/orders-ops-strip";
import { OrdersTable } from "@/components/orders/orders-table";
import { buttonVariants } from "@/components/ui/button";
import { getAuthRuntime, getSessionPayload, requirePageAuthContext } from "@/lib/auth/server";
import { listOrders } from "@/lib/order-service";
import { getDailySalesReport } from "@/lib/report-service";
import { buildQueryHref } from "@/lib/query";

export const metadata: Metadata = {
  title: "Transaksi — Workshop POS",
};

export const dynamic = "force-dynamic";

interface OrdersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const params = await searchParams;
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);

  if (authContext.outletIds.length === 0) forbidden();

  const parsed = orderListQuerySchema.safeParse({
    q: firstValue(params.q),
    status: firstValue(params.status),
    from: firstValue(params.from),
    to: firstValue(params.to),
    page: firstValue(params.page),
    pageSize: firstValue(params.pageSize),
  });
  const query: OrderListQuery = parsed.success
    ? parsed.data
    : orderListQuerySchema.parse({});

  const hasFilters = Boolean(query.q || query.status || query.from || query.to);
  const queryForLinks = {
    q: query.q,
    status: query.status,
    from: query.from,
    to: query.to,
    pageSize: query.pageSize === 25 ? undefined : String(query.pageSize),
  };

  const canCreate =
    can(session.user.role, "create_sale") || can(session.user.role, "service_intake");

  const canViewOps = can(session.user.role, "view_reports");
  const today = todayBusinessDate();
  let opsReport: Awaited<ReturnType<typeof getDailySalesReport>> | null = null;
  let opsError: string | null = null;
  if (canViewOps) {
    try {
      opsReport = await getDailySalesReport(
        getAuthRuntime().db,
        authContext,
        reportRangeQuerySchema.parse({ from: today, to: today }),
      );
    } catch {
      opsError = "Ringkasan operasional gagal dimuat. Angka tidak ditampilkan.";
    }
  }

  return (
    <div className="bo-page bo-stack">
      <PageHeader
        title="Transaksi"
        description="Penjualan dan nota servis di outlet yang dapat Anda akses."
        backLink={{ href: "/", label: "Kembali ke beranda" }}
        actions={
          canCreate ? (
            <Link className={buttonVariants({ variant: "primary" })} href="/orders/new">
              Transaksi baru
            </Link>
          ) : undefined
        }
      />

      {canViewOps ? <OrdersOpsStrip report={opsReport} error={opsError} /> : null}

      <OrderFilter
        query={{
          q: query.q,
          status: query.status,
          from: query.from,
          to: query.to,
        }}
        hasFilters={hasFilters}
      />

      <Suspense
        fallback={<TableSkeleton label="Memuat transaksi…" testId="orders-loading" rows={8} withFilterBar={false} />}
      >
        <OrdersList
          authContext={authContext}
          query={query}
          hasFilters={hasFilters}
          queryForLinks={queryForLinks}
        />
      </Suspense>

      {hasFilters ? (
        <p className="text-sm">
          <Link className="bo-back-link" href={buildQueryHref("/orders", {})}>
            Hapus semua filter
          </Link>
        </p>
      ) : null}
    </div>
  );
}

interface OrdersListProps {
  authContext: AuthContext;
  query: OrderListQuery;
  hasFilters: boolean;
  queryForLinks: Record<string, string | undefined>;
}

async function OrdersList({ authContext, query, hasFilters, queryForLinks }: OrdersListProps) {
  let result: Awaited<ReturnType<typeof listOrders>> | null = null;
  let failure: string | null = null;
  try {
    result = await listOrders(getAuthRuntime().db, authContext, query);
  } catch (error) {
    if (!isAuthError(error)) throw error;
    if (error.status === 403) forbidden();
    failure = error.message;
  }

  if (failure) {
    return (
      <ErrorState
        title="Transaksi gagal dimuat."
        actions={
          <Link className={buttonVariants({ variant: "secondary" })} href="/orders">
            Coba lagi
          </Link>
        }
      >
        <p>{failure}</p>
        <p>Angka tidak ditampilkan; tidak ada data yang berubah.</p>
      </ErrorState>
    );
  }

  if (!result) {
    return (
      <EmptyState title="Belum ada transaksi.">
        <p>Transaksi pertama akan muncul di sini setelah dibuat di kasir.</p>
      </EmptyState>
    );
  }

  return (
    <>
      {result.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "Tidak ada hasil untuk filter ini." : "Belum ada transaksi."}
        >
          {hasFilters ? (
            <p>Ubah kata kunci, status, atau rentang tanggal, lalu terapkan filter kembali.</p>
          ) : (
            <p>Transaksi pertama akan muncul di sini setelah dibuat di kasir.</p>
          )}
        </EmptyState>
      ) : (
        <OrdersTable items={result.items} />
      )}
      <Pagination
        page={query.page}
        pageSize={query.pageSize}
        total={result.total}
        totalPages={result.totalPages}
        basePath="/orders"
        query={queryForLinks}
        label="transaksi"
      />
    </>
  );
}
