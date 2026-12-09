import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Ban, ReceiptText, RotateCcw } from "lucide-react";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getVoidLogReport } from "@/server/services/reports/void-log";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import {
  ExportLink,
  OwnerOutletField,
  ReportError,
  ReportFilterPanel,
  ReportRangeFields,
} from "@/components/reports/report-controls";
import { IndexListBody, IndexListCard } from "@/components/filters";
import { StatCard, StatGrid } from "@/components/stat-card";
import {
  buildReportHref,
  parseReportRange,
  resolveReportOutlet,
} from "@/components/reports/filters";
import { guardReport, loadReport } from "@/components/reports/guard";
import { paymentMethodLabel } from "@/components/reports/labels";
import { StatusAlert } from "@/components/status-alert";
import { CursorPagination } from "@/components/cursor-pagination";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.reports.nav.voidLog };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  outletId?: string;
  cursor?: string;
}>;

export default async function VoidLogReportPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.reports.eyebrow}
          title={messages.reports.nav.voidLog}
          description={messages.reports.voidLog.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const params = await searchParams;
  const range = parseReportRange(params);
  const outlet = resolveReportOutlet(params.outletId, {
    isOwner: context.isOwner,
    activeOutletId: context.activeOutlet.id,
  });
  const invalid = range.invalid || outlet.invalid;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;

  const guard = await guardReport(context.actor, "void-log", outlet.outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/void-log" />;
  }

  const result = await loadReport(() =>
    getVoidLogReport(guard.scope, {
      outletId: outlet.outletId,
      from: range.from,
      to: range.to,
      limit: 50,
      ...(cursor ? { cursor } : {}),
    }),
  );
  if (!result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/void-log" />;
  }

  const report = result.value;
  const exportHref = buildReportHref("/api/v1/reports/void-log/export.xlsx", {
    outletId: outlet.outletId,
    from: range.from,
    to: range.to,
  });
  const nextHref = buildReportHref("/reports/void-log", {
    outletId: context.isOwner ? outlet.outletId : undefined,
    from: range.from,
    to: range.to,
    cursor: report.nextCursor,
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.nav.voidLog}
        description={messages.reports.voidLog.subtitle}
        actions={<ExportLink href={exportHref} />}
      />

      <p className="text-sm text-muted-foreground">
        {messages.reports.common.period}:{" "}
        <span className="font-medium text-foreground">
          {formatDate(range.from)} – {formatDate(range.to)}
        </span>
      </p>

      <StatGrid>
        <StatCard
          label={messages.reports.voidLog.totals.count}
          value={formatNumber(report.data.totals.count)}
          icon={Ban}
        />
        <StatCard
          label={messages.reports.voidLog.totals.total}
          value={formatMoney(report.data.totals.total)}
          icon={ReceiptText}
        />
        <StatCard
          label={messages.reports.voidLog.totals.refunded}
          value={formatMoney(report.data.totals.refunded)}
          icon={RotateCcw}
        />
      </StatGrid>

      <IndexListCard>
        <ReportFilterPanel>
          {context.isOwner ? (
            <OwnerOutletField outlets={context.outlets} value={outlet.outletId} />
          ) : null}
          <ReportRangeFields from={range.from} to={range.to} />
        </ReportFilterPanel>

        <IndexListBody
          pagination={report.nextCursor ? <CursorPagination nextHref={nextHref} /> : undefined}
        >
          {invalid ? (
            <div className="p-3">
              <StatusAlert tone="warning">{messages.reports.common.invalidFilters}</StatusAlert>
            </div>
          ) : null}

          {report.data.rows.length === 0 ? (
            <EmptyState
              title={messages.reports.voidLog.emptyTitle}
              description={messages.reports.voidLog.emptyDescription}
            />
          ) : (
            <Table aria-label={messages.reports.voidLog.table.caption}>
              <TableCaption>{messages.reports.voidLog.table.caption}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.reports.voidLog.table.outlet}</TableHead>
                  <TableHead>{messages.reports.voidLog.table.invoice}</TableHead>
                  <TableHead>{messages.reports.voidLog.table.transactionDate}</TableHead>
                  <TableHead>{messages.reports.voidLog.table.voidedAt}</TableHead>
                  <TableHead>{messages.reports.voidLog.table.voidedBy}</TableHead>
                  <TableHead>{messages.reports.voidLog.table.reason}</TableHead>
                  <TableHead className="text-right">
                    {messages.reports.voidLog.table.total}
                  </TableHead>
                  <TableHead>{messages.reports.voidLog.table.refund}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.data.rows.map((row) => (
                  <TableRow key={row.transactionId}>
                    <TableCell className="font-medium">
                      <span className="block">{row.outlet.name}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {row.outlet.code}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">{row.invoiceNumber}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(row.transactionDate)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(row.voidedAt)}
                    </TableCell>
                    <TableCell>{row.voidedBy.name}</TableCell>
                    <TableCell className="max-w-[26rem] whitespace-pre-wrap break-words text-sm">
                      {row.reason}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.total)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.refund ? (
                        <div className="space-y-0.5">
                          <p className="font-medium">
                            {paymentMethodLabel(row.refund.method)}{" "}
                            <span className="tabular-nums">{formatMoney(row.refund.amount)}</span>
                          </p>
                          <p className="text-xs text-muted-foreground">{row.refund.reference}</p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          {messages.reports.voidLog.refundNone}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
