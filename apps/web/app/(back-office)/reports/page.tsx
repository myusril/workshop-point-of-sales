import { AuthError, can, type AuthContext } from "@workshop-pos/auth";
import {
  reportDateQuerySchema,
  reportKindSchema,
  reportRangeQuerySchema,
  stockValuationQuerySchema,
  type ReportKind,
  type ReportRangeQuery,
  type ReportResponse,
} from "@workshop-pos/contracts";
import { isBusinessDate, todayBusinessDate } from "@workshop-pos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import {
  OutletUnavailableState,
  resolveActiveOutlet,
} from "@/components/back-office/active-outlet";
import { PageHeader } from "@/components/back-office/page-header";
import { EmptyState, ErrorState } from "@/components/back-office/state-block";
import { TableSkeleton } from "@/components/back-office/table-skeleton";
import { ReportFilter } from "@/components/reports/report-filter";
import {
  REPORT_DESCRIPTIONS,
  REPORT_LABELS,
} from "@/components/reports/report-labels";
import { ReportNav } from "@/components/reports/report-nav";
import {
  DailySalesTable,
  PaymentMixTable,
  SalesFiguresSummary,
  ServiceProductTable,
  StatusCountsTable,
  StockValuationTable,
  TechnicianTable,
  VoidsTable,
} from "@/components/reports/report-tables";
import { buttonVariants } from "@/components/ui/button";
import {
  getAuthRuntime,
  getSessionPayload,
  requirePageAuthContext,
} from "@/lib/auth/server";
import { buildQueryHref } from "@/lib/query";
import { formatWibDate } from "@/lib/format";
import {
  getDailySalesReport,
  getEndOfDayReport,
  getPaymentMixReport,
  getServiceProductReport,
  getStockValuationReport,
  getTechnicianProductivityReport,
} from "@/lib/report-service";

export const metadata: Metadata = {
  title: "Laporan — Workshop POS",
};

export const dynamic = "force-dynamic";

interface ReportsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function resolveDate(value: string | undefined, fallback: string): string {
  return value && isBusinessDate(value) ? value : fallback;
}

function validatePeriod(kind: ReportKind, from: string, to: string) {
  return kind === "stock-valuation"
    ? stockValuationQuerySchema.safeParse({ asOf: to })
    : kind === "end-of-day"
      ? reportDateQuerySchema.safeParse({ date: from })
      : reportRangeQuerySchema.safeParse({ from, to });
}

/** The visible period names the same dates the table and CSV use. */
function periodLabel(kind: ReportKind, from: string, to: string): string {
  if (kind === "end-of-day") return `Tanggal ${formatWibDate(`${from}T00:00:00+07:00`)}`;
  if (kind === "stock-valuation") return `per ${formatWibDate(`${to}T00:00:00+07:00`)}`;
  return from === to
    ? `Tanggal ${formatWibDate(`${from}T00:00:00+07:00`)}`
    : `${formatWibDate(`${from}T00:00:00+07:00`)}–${formatWibDate(`${to}T00:00:00+07:00`)}`;
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const params = await searchParams;
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);

  if (!can(session.user.role, "view_reports")) forbidden();

  const activeOutlet = resolveActiveOutlet(session.outlets, session.session.activeOutletId);
  if (!activeOutlet) {
    return (
      <main className="bo-page">
        <PageHeader title="Laporan" />
        <OutletUnavailableState>
          <p>
            Laporan selalu dibatasi ke satu outlet aktif. Pilih outlet dari kontrol outlet di menu
            samping; tidak ada angka yang ditampilkan sampai outlet dipilih.
          </p>
        </OutletUnavailableState>
      </main>
    );
  }

  const parsedKind = reportKindSchema.safeParse(firstValue(params.report));
  const kind: ReportKind = parsedKind.success ? parsedKind.data : "daily-sales";
  const today = todayBusinessDate();
  const requestedFrom = resolveDate(firstValue(params.from), today);
  // A single-date report never inherits a stale second date from the URL.
  const to = kind === "end-of-day" ? requestedFrom : resolveDate(firstValue(params.to), requestedFrom);
  // Stock valuation is keyed by its as-of date; keeping `from` equal keeps the
  // nav/filter links from carrying a reversed range into another report.
  const from = kind === "stock-valuation" ? to : requestedFrom;
  // The active outlet is the only report scope; a query parameter can never
  // widen the page to another outlet or a consolidated total.
  const outletId = activeOutlet.id;
  const periodValid = validatePeriod(kind, from, to).success;
  const canExport = can(session.user.role, "export_csv") && periodValid;

  return (
    <main className="bo-page">
      <PageHeader
        title={`Laporan ${activeOutlet.name}`}
        description={`${REPORT_LABELS[kind]} · ${periodLabel(kind, from, to)}. ${REPORT_DESCRIPTIONS[kind]}`}
      />
      <p className="bo-page-header__description [overflow-wrap:anywhere]">
        Outlet aktif: {activeOutlet.name}.
      </p>

      <div className="bo-stack">
        <ReportNav current={kind} query={{ from, to }} />
        <ReportFilter
          kind={kind}
          from={from}
          to={to}
          outletId={outletId}
          outletName={activeOutlet.name}
          canExport={canExport}
        />

        <Suspense
          fallback={
            <TableSkeleton
              label="Memuat laporan…"
              testId="reports-loading"
              withFilterBar={false}
            />
          }
        >
          <ReportData
            kind={kind}
            from={from}
            to={to}
            outletId={outletId}
            outletName={activeOutlet.name}
            context={authContext}
          />
        </Suspense>
      </div>
    </main>
  );
}

interface ReportDataProps {
  kind: ReportKind;
  from: string;
  to: string;
  outletId: string;
  outletName: string;
  context: AuthContext;
}

type LoadedReport =
  | { ok: true; report: ReportResponse }
  | { ok: false; message: string; retry: "same" | "reset" };

async function loadReport({
  kind,
  from,
  to,
  outletId,
  context,
}: ReportDataProps): Promise<LoadedReport> {
  const validation = validatePeriod(kind, from, to);
  if (!validation.success) {
    return {
      ok: false,
      message: validation.error.issues[0]?.message ?? "Periode laporan tidak valid.",
      retry: "reset",
    };
  }

  const db = getAuthRuntime().db;
  const range: ReportRangeQuery = { from, to, outletId };

  try {
    switch (kind) {
      case "daily-sales":
        return { ok: true, report: await getDailySalesReport(db, context, range) };
      case "payment-mix":
        return { ok: true, report: await getPaymentMixReport(db, context, range) };
      case "service-product":
        return { ok: true, report: await getServiceProductReport(db, context, range) };
      case "technician-productivity":
        return {
          ok: true,
          report: await getTechnicianProductivityReport(db, context, range),
        };
      case "stock-valuation":
        return {
          ok: true,
          report: await getStockValuationReport(db, context, { asOf: to, outletId }),
        };
      case "end-of-day":
        return {
          ok: true,
          report: await getEndOfDayReport(db, context, { date: from, outletId }),
        };
    }
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof AuthError
          ? error.message
          : "Laporan gagal dimuat. Periksa koneksi, lalu coba lagi.",
      retry: "same",
    };
  }
}

async function ReportData(props: ReportDataProps) {
  const result = await loadReport(props);
  const retryHref = buildQueryHref(
    "/reports",
    result.ok || result.retry === "same"
      ? { report: props.kind, from: props.from, to: props.to }
      : { report: props.kind },
  );

  if (!result.ok) {
    return (
      <ReportPanel
        id="report-error"
        title={REPORT_LABELS[props.kind]}
        outletName={props.outletName}
      >
        <ErrorState
          title="Laporan gagal dimuat."
          actions={
            <Link className={buttonVariants({ variant: "secondary" })} href={retryHref}>
              Coba lagi
            </Link>
          }
        >
          {result.message} Angka tidak ditampilkan agar tidak menyesatkan.
        </ErrorState>
      </ReportPanel>
    );
  }

  return <ReportView report={result.report} />;
}

function ReportPanel({
  id,
  title,
  outletName,
  children,
  flush = false,
}: {
  id: string;
  title: string;
  outletName: string;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="bo-panel" aria-labelledby={`${id}-title ${id}-outlet`}>
      <div className="bo-panel__header">
        <h2 className="bo-panel__title" id={`${id}-title`}>
          {title}
        </h2>
        <span
          className="bo-panel__meta min-w-0 [overflow-wrap:anywhere]"
          id={`${id}-outlet`}
        >
          {outletName}
        </span>
      </div>
      <div className={`bo-panel__body${flush ? " bo-panel__body--flush" : ""}`}>{children}</div>
    </section>
  );
}

function ReportView({ report }: { report: ReportResponse }) {
  switch (report.report) {
    case "daily-sales":
      return (
        <ReportPanel
          id="daily-sales"
          title={REPORT_LABELS[report.report]}
          outletName={report.outlet.name}
          flush
        >
          <DailySalesTable report={report} />
        </ReportPanel>
      );
    case "payment-mix":
      return (
        <ReportPanel
          id="payment-mix"
          title={REPORT_LABELS[report.report]}
          outletName={report.outlet.name}
          flush
        >
          <PaymentMixTable report={report} />
        </ReportPanel>
      );
    case "service-product":
      return (
        <ReportPanel
          id="service-product"
          title={REPORT_LABELS[report.report]}
          outletName={report.outlet.name}
          flush
        >
          <ServiceProductTable report={report} />
        </ReportPanel>
      );
    case "technician-productivity":
      return (
        <ReportPanel
          id="technician-productivity"
          title={REPORT_LABELS[report.report]}
          outletName={report.outlet.name}
        >
          <TechnicianTable report={report} />
        </ReportPanel>
      );
    case "stock-valuation":
      return (
        <ReportPanel
          id="stock-valuation"
          title={`Valuasi stok per ${formatWibDate(`${report.asOf}T00:00:00+07:00`)}`}
          outletName={report.outlet.name}
          flush
        >
          <StockValuationTable report={report} />
        </ReportPanel>
      );
    case "end-of-day": {
      const empty = report.figures.orderCount === 0 && report.voids.length === 0;
      return (
        <div className="bo-stack">
          {empty ? (
            <EmptyState title={`Tidak ada transaksi pada ${report.date}.`}>
              Angka di bawah adalah nol yang eksplisit; tidak ada baris yang dikarang.
            </EmptyState>
          ) : null}
          <ReportPanel
            id="eod-summary"
            title={`Akhir hari ${formatWibDate(`${report.date}T00:00:00+07:00`)}`}
            outletName={report.outlet.name}
          >
            <SalesFiguresSummary report={report} />
          </ReportPanel>
          <ReportPanel
            id="eod-status"
            title="Jumlah transaksi menurut status"
            outletName={report.outlet.name}
            flush
          >
            <StatusCountsTable counts={report.countsByStatus} />
          </ReportPanel>
          <ReportPanel
            id="eod-payment"
            title="Komposisi pembayaran"
            outletName={report.outlet.name}
            flush
          >
            <PaymentMixTable
              report={{
                report: "payment-mix",
                outlet: report.outlet,
                from: report.date,
                to: report.date,
                generatedAt: report.generatedAt,
                ...report.paymentMix,
              }}
            />
          </ReportPanel>
          <ReportPanel
            id="eod-void"
            title="Transaksi dibatalkan"
            outletName={report.outlet.name}
          >
            <VoidsTable report={report} />
          </ReportPanel>
        </div>
      );
    }
  }
}
