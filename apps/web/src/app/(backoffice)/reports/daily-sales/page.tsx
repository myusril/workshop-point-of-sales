import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CircleCheck, Clock, ReceiptText, RotateCcw, Scale, Wallet } from "lucide-react";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getDailySalesReport } from "@/server/services/reports/daily-sales";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import {
  ExportLink,
  IncludeVoidField,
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
  readBooleanParam,
  resolveReportOutlet,
} from "@/components/reports/filters";
import { guardReport, loadReport } from "@/components/reports/guard";
import { StatusAlert } from "@/components/status-alert";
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
export const metadata: Metadata = { title: messages.reports.nav.dailySales };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  outletId?: string;
  includeVoid?: string;
}>;

export default async function DailySalesReportPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.reports.eyebrow}
          title={messages.reports.nav.dailySales}
          description={messages.reports.dailySales.subtitle}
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
  const includeVoid = readBooleanParam(params.includeVoid);
  const invalid = range.invalid || outlet.invalid || includeVoid.invalid;

  const guard = await guardReport(context.actor, "daily-sales", outlet.outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/daily-sales" />;
  }

  const result = await loadReport(() =>
    getDailySalesReport(guard.scope, {
      outletId: outlet.outletId,
      from: range.from,
      to: range.to,
      includeVoid: includeVoid.value,
    }),
  );
  if (!result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/daily-sales" />;
  }

  const report = result.value;
  const empty = report.totals.transactionCount === 0 && report.void.count === 0;
  const exportHref = buildReportHref("/api/v1/reports/daily-sales/export.xlsx", {
    outletId: outlet.outletId,
    from: range.from,
    to: range.to,
    includeVoid: includeVoid.value ? "true" : undefined,
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.nav.dailySales}
        description={messages.reports.dailySales.subtitle}
        actions={<ExportLink href={exportHref} />}
      />

      <p className="text-sm text-muted-foreground">
        {messages.reports.common.period}:{" "}
        <span className="font-medium text-foreground">
          {formatDate(range.from)} – {formatDate(range.to)}
        </span>
      </p>

      <StatGrid className="xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label={messages.reports.dailySales.kpi.transactions}
          value={formatNumber(report.totals.transactionCount)}
          icon={ReceiptText}
        />
        <StatCard
          label={messages.reports.dailySales.kpi.total}
          value={formatMoney(report.totals.total)}
          icon={Wallet}
        />
        <StatCard
          label={messages.reports.dailySales.kpi.paid}
          value={formatMoney(report.totals.paid)}
          icon={CircleCheck}
        />
        <StatCard
          label={messages.reports.dailySales.kpi.outstanding}
          value={formatMoney(report.totals.outstanding)}
          icon={Clock}
        />
        <StatCard
          label={messages.reports.dailySales.kpi.variance}
          value={formatMoney(report.totals.variance)}
          icon={Scale}
        />
        <StatCard
          label={messages.reports.dailySales.kpi.refunds}
          value={formatMoney(report.totals.refunds)}
          icon={RotateCcw}
        />
      </StatGrid>

      <IndexListCard>
        <ReportFilterPanel>
          {context.isOwner ? (
            <OwnerOutletField outlets={context.outlets} value={outlet.outletId} />
          ) : null}
          <ReportRangeFields from={range.from} to={range.to} />
          <IncludeVoidField checked={includeVoid.value} />
        </ReportFilterPanel>

        <IndexListBody>
          {invalid ? (
            <div className="p-3">
              <StatusAlert tone="warning">{messages.reports.common.invalidFilters}</StatusAlert>
            </div>
          ) : null}

          {empty ? (
            <EmptyState
              title={messages.reports.dailySales.emptyTitle}
              description={messages.reports.dailySales.emptyDescription}
            />
          ) : (
            <Table aria-label={messages.reports.dailySales.table.caption}>
              <TableCaption>{messages.reports.dailySales.table.caption}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.reports.dailySales.table.outlet}</TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.transactions}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.labour}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.parts}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.subtotal}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.discount}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.tax}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.total}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.paid}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.outstanding}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.reports.dailySales.table.refunds}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.map((row) => (
                  <TableRow key={row.outlet.id}>
                    <TableCell className="font-medium">
                      <span className="block">{row.outlet.name}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {row.outlet.code}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.transactionCount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.labourTotal)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.partsTotal)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.subtotal)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.discount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.tax)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatMoney(row.total)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.paid)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.outstanding)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.refunds)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/40 font-semibold">
                  <TableCell>{messages.reports.common.total}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(report.totals.transactionCount)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.labourTotal)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.partsTotal)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.subtotal)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.discount)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.tax)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.total)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.paid)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.outstanding)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(report.totals.refunds)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </IndexListBody>
      </IndexListCard>

      {includeVoid.value && report.void.rows ? (
        <section
          aria-labelledby="daily-sales-void-title"
          className="space-y-3 rounded-xl border border-dashed p-4"
        >
          <div className="space-y-1">
            <h2 id="daily-sales-void-title" className="text-base font-semibold">
              {messages.reports.dailySales.void.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {messages.reports.dailySales.void.description}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">
                {messages.reports.dailySales.void.count}:{" "}
              </span>
              <span className="font-medium tabular-nums">{formatNumber(report.void.count)}</span>
            </p>
            <p>
              <span className="text-muted-foreground">
                {messages.reports.dailySales.void.total}:{" "}
              </span>
              <span className="font-medium tabular-nums">{formatMoney(report.void.total)}</span>
            </p>
            <p>
              <span className="text-muted-foreground">
                {messages.reports.dailySales.void.refunded}:{" "}
              </span>
              <span className="font-medium tabular-nums">{formatMoney(report.void.refunded)}</span>
            </p>
          </div>
          <Table aria-label={messages.reports.dailySales.void.caption}>
            <TableCaption>{messages.reports.dailySales.void.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.reports.common.outlet}</TableHead>
                <TableHead className="text-right">
                  {messages.reports.dailySales.void.count}
                </TableHead>
                <TableHead className="text-right">
                  {messages.reports.dailySales.void.total}
                </TableHead>
                <TableHead className="text-right">
                  {messages.reports.dailySales.void.refunded}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.void.rows.map((row) => (
                <TableRow key={row.outlet.id}>
                  <TableCell className="font-medium">
                    {row.outlet.name}{" "}
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {row.outlet.code}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(row.count)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(row.total)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(row.refunded)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}
