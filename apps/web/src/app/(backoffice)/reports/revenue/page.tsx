import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ListChecks, Wallet } from "lucide-react";
import type { RevenueLineTypeRow, RevenueMethodRow } from "@workshop/contracts";
import { formatMoney as formatMoneyValue, parseMoney } from "@workshop/domain";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getRevenueReport } from "@/server/services/reports/revenue";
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
  ShareBar,
} from "@/components/reports/report-controls";
import { FilterActions } from "@/components/filters";
import { StatCard, StatGrid } from "@/components/stat-card";
import {
  buildReportHref,
  parseReportRange,
  readBooleanParam,
  resolveReportOutlet,
} from "@/components/reports/filters";
import { guardReport, loadReport } from "@/components/reports/guard";
import { paymentMethodLabel, revenueLineTypeLabel } from "@/components/reports/labels";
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
export const metadata: Metadata = { title: messages.reports.nav.revenue };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  outletId?: string;
  includeVoid?: string;
}>;

function MethodTable({
  methods,
  total,
  caption,
}: {
  methods: RevenueMethodRow[];
  total: string;
  caption: string;
}) {
  return (
    <Table aria-label={caption}>
      <TableCaption>{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.revenue.methods.method}</TableHead>
          <TableHead className="text-right">{messages.reports.revenue.methods.count}</TableHead>
          <TableHead className="text-right">{messages.reports.revenue.methods.amount}</TableHead>
          <TableHead>{messages.reports.revenue.methods.share}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {methods.map((row) => (
          <TableRow key={row.method}>
            <TableCell className="font-medium">{paymentMethodLabel(row.method)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(row.paymentCount)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatMoney(row.amount)}</TableCell>
            <TableCell>
              <ShareBar
                amount={row.amount}
                total={total}
                label={`${paymentMethodLabel(row.method)} ${formatMoney(row.amount)}`}
              />
            </TableCell>
          </TableRow>
        ))}
        <TableRow className="bg-muted/40 font-semibold">
          <TableCell>{messages.reports.common.total}</TableCell>
          <TableCell className="text-right tabular-nums">
            {formatNumber(methods.reduce((sum, row) => sum + row.paymentCount, 0))}
          </TableCell>
          <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
          <TableCell />
        </TableRow>
      </TableBody>
    </Table>
  );
}

function LineTypeTable({ rows, caption }: { rows: RevenueLineTypeRow[]; caption: string }) {
  return (
    <Table aria-label={caption}>
      <TableCaption>{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.revenue.lines.type}</TableHead>
          <TableHead className="text-right">{messages.reports.revenue.lines.count}</TableHead>
          <TableHead className="text-right">{messages.reports.revenue.lines.quantity}</TableHead>
          <TableHead className="text-right">{messages.reports.revenue.lines.amount}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.lineType}>
            <TableCell className="font-medium">{revenueLineTypeLabel(row.lineType)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatNumber(row.lineCount)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatQuantity(row.quantity)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatMoney(row.amount)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function RevenueReportPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.reports.eyebrow}
          title={messages.reports.nav.revenue}
          description={messages.reports.revenue.subtitle}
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

  const guard = await guardReport(context.actor, "revenue", outlet.outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/revenue" />;
  }

  const result = await loadReport(() =>
    getRevenueReport(guard.scope, {
      outletId: outlet.outletId,
      from: range.from,
      to: range.to,
      includeVoid: includeVoid.value,
    }),
  );
  if (!result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/revenue" />;
  }

  const report = result.value;
  const empty =
    report.totals.methods.every(
      (method) => method.paymentCount === 0 && method.amount === "0.00",
    ) && report.totals.lineTypes.every((line) => line.lineCount === 0 && line.amount === "0.00");
  const exportHref = buildReportHref("/api/v1/reports/revenue/export.xlsx", {
    outletId: outlet.outletId,
    from: range.from,
    to: range.to,
    includeVoid: includeVoid.value ? "true" : undefined,
  });
  const filtered = Boolean(params.from || params.to || params.outletId || params.includeVoid);
  const consolidated = guard.scope.mode === "consolidated";

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.nav.revenue}
        description={messages.reports.revenue.subtitle}
        actions={<ExportLink href={exportHref} />}
      />

      {invalid ? (
        <StatusAlert tone="warning">{messages.reports.common.invalidFilters}</StatusAlert>
      ) : null}

      <ReportFilterPanel
        actions={
          <FilterActions
            applyLabel={messages.reports.common.apply}
            resetHref="/reports/revenue"
            resetLabel={messages.reports.common.reset}
            showReset={filtered}
          />
        }
      >
        {context.isOwner ? (
          <OwnerOutletField outlets={context.outlets} value={outlet.outletId} />
        ) : null}
        <ReportRangeFields from={range.from} to={range.to} />
        <IncludeVoidField checked={includeVoid.value} />
      </ReportFilterPanel>

      <p className="text-sm text-muted-foreground">
        {messages.reports.common.period}:{" "}
        <span className="font-medium text-foreground">
          {formatDate(range.from)} – {formatDate(range.to)}
        </span>
      </p>

      <StatGrid>
        <StatCard
          label={messages.reports.revenue.totals.payments}
          value={formatMoney(report.totals.paymentTotal)}
          icon={Wallet}
        />
        <StatCard
          label={messages.reports.revenue.totals.lines}
          value={formatMoney(report.totals.lineTotal)}
          icon={ListChecks}
        />
      </StatGrid>

      {empty ? (
        <EmptyState
          title={messages.reports.revenue.emptyTitle}
          description={messages.reports.revenue.emptyDescription}
        />
      ) : (
        <>
          <div className="space-y-4">
            <h2 className="text-base font-semibold">{messages.reports.revenue.methods.title}</h2>
            <MethodTable
              methods={report.totals.methods}
              total={report.totals.paymentTotal}
              caption={messages.reports.revenue.methods.caption}
            />
          </div>

          <div className="space-y-4">
            <h2 className="text-base font-semibold">{messages.reports.revenue.lines.title}</h2>
            <LineTypeTable
              rows={report.totals.lineTypes}
              caption={messages.reports.revenue.lines.caption}
            />
          </div>
        </>
      )}

      {!empty && consolidated ? (
        <section aria-labelledby="revenue-outlet-title" className="space-y-4">
          <h2 id="revenue-outlet-title" className="text-base font-semibold">
            {messages.reports.common.consolidated}
          </h2>
          {report.rows.map((row) => {
            const outletTotal = row.methods.reduce(
              (sum, method) => sum + parseMoney(method.amount),
              0n,
            );
            return (
              <div key={row.outlet.id} className="space-y-3 rounded-xl border p-4">
                <h3 className="text-sm font-semibold">
                  {row.outlet.name}{" "}
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">
                    {row.outlet.code}
                  </span>
                </h3>
                <MethodTable
                  methods={row.methods}
                  total={formatMoneyValue(outletTotal)}
                  caption={`${messages.reports.revenue.methods.caption} ${row.outlet.name}`}
                />
                <LineTypeTable
                  rows={row.lineTypes}
                  caption={`${messages.reports.revenue.lines.caption} ${row.outlet.name}`}
                />
              </div>
            );
          })}
        </section>
      ) : null}

      {includeVoid.value && report.void ? (
        <section
          aria-labelledby="revenue-void-title"
          className="space-y-4 rounded-xl border border-dashed p-4"
        >
          <div className="space-y-1">
            <h2 id="revenue-void-title" className="text-base font-semibold">
              {messages.reports.revenue.void.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {messages.reports.revenue.void.description}
            </p>
          </div>
          <MethodTable
            methods={report.void.totals.methods}
            total={report.void.totals.paymentTotal}
            caption={messages.reports.revenue.void.methodsCaption}
          />
          <LineTypeTable
            rows={report.void.totals.lineTypes}
            caption={messages.reports.revenue.void.linesCaption}
          />
        </section>
      ) : null}
    </div>
  );
}
