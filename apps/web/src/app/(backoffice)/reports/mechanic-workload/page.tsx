import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Gauge, ListChecks } from "lucide-react";
import type {
  MechanicWorkloadSelfRow,
  WorkloadAggregateRow,
  WorkloadAggregateTotals,
} from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatQuantity,
} from "@/lib/format";
import { messages } from "@/lib/messages";
import { CursorPagination } from "@/components/cursor-pagination";
import { getMechanicWorkloadReport } from "@/server/services/reports/mechanic-workload";
import { AccessDenied } from "@/components/access-denied";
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
import { workloadStatusLabel } from "@/components/reports/labels";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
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
export const metadata: Metadata = { title: messages.reports.nav.mechanicWorkload };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  outletId?: string;
  includeVoid?: string;
  cursor?: string;
}>;

function AggregateTable({
  rows,
  totals,
  caption,
}: {
  rows: WorkloadAggregateRow[];
  totals: WorkloadAggregateTotals;
  caption: string;
}) {
  return (
    <Table aria-label={caption}>
      <TableCaption>{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.workload.table.outlet}</TableHead>
          <TableHead>{messages.reports.workload.table.mechanic}</TableHead>
          <TableHead className="text-right">{messages.reports.workload.table.lines}</TableHead>
          <TableHead className="text-right">{messages.reports.workload.table.quantity}</TableHead>
          <TableHead className="text-right">{messages.reports.workload.table.value}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={`${row.outlet.id}-${row.mechanic?.id ?? "unassigned"}`}>
            <TableCell className="font-medium">
              <span className="block">{row.outlet.name}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{row.outlet.code}</span>
            </TableCell>
            <TableCell>{row.mechanic?.name ?? messages.reports.workload.unassigned}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(row.labourLineCount)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatQuantity(row.quantity)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatMoney(row.value)}</TableCell>
          </TableRow>
        ))}
        <TableRow className="bg-muted/40 font-semibold">
          <TableCell colSpan={2}>{messages.reports.common.total}</TableCell>
          <TableCell className="text-right tabular-nums">
            {formatNumber(totals.labourLineCount)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatQuantity(totals.quantity)}
          </TableCell>
          <TableCell className="text-right tabular-nums">{formatMoney(totals.value)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

function SelfTable({ rows, caption }: { rows: MechanicWorkloadSelfRow[]; caption: string }) {
  return (
    <Table aria-label={caption}>
      <TableCaption>{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.workload.selfTable.invoice}</TableHead>
          <TableHead>{messages.reports.workload.selfTable.date}</TableHead>
          <TableHead>{messages.reports.workload.selfTable.description}</TableHead>
          <TableHead className="text-right">
            {messages.reports.workload.selfTable.quantity}
          </TableHead>
          <TableHead>{messages.reports.workload.selfTable.status}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, index) => (
          <TableRow key={`${row.invoiceNumber}-${row.transactionDate}-${index}`}>
            <TableCell className="font-medium tabular-nums">{row.invoiceNumber}</TableCell>
            <TableCell className="whitespace-nowrap">
              {formatDateTime(row.transactionDate)}
            </TableCell>
            <TableCell>{row.description ?? messages.common.notAvailable}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatQuantity(row.quantity)}
            </TableCell>
            <TableCell>
              <Badge variant={row.status === "void" ? "outline" : "secondary"}>
                {workloadStatusLabel(row.status)}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function MechanicWorkloadReportPage({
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
          title={messages.reports.nav.mechanicWorkload}
          description={messages.reports.workload.subtitle}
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
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;

  const guard = await guardReport(context.actor, "mechanic-workload", outlet.outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/mechanic-workload" />;
  }

  const result = await loadReport(() =>
    getMechanicWorkloadReport(context.actor, guard.scope, {
      outletId: outlet.outletId,
      from: range.from,
      to: range.to,
      includeVoid: includeVoid.value,
      limit: 50,
      ...(cursor ? { cursor } : {}),
    }),
  );
  if (!result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/mechanic-workload" />;
  }

  const report = result.value;
  const isSelf = report.data.mode === "self";
  const selfFinalRows =
    report.data.mode === "self" ? report.data.rows.filter((row) => row.status === "final") : [];
  const selfVoidRows =
    report.data.mode === "self" ? report.data.rows.filter((row) => row.status === "void") : [];
  const title = isSelf
    ? messages.reports.workload.selfTitle
    : messages.reports.nav.mechanicWorkload;
  const description = isSelf
    ? messages.reports.workload.selfSubtitle
    : messages.reports.workload.subtitle;
  const exportHref = buildReportHref("/api/v1/reports/mechanic-workload/export.xlsx", {
    outletId: outlet.outletId,
    from: range.from,
    to: range.to,
    includeVoid: includeVoid.value ? "true" : undefined,
  });
  const nextHref = buildReportHref("/reports/mechanic-workload", {
    outletId: context.isOwner ? outlet.outletId : undefined,
    from: range.from,
    to: range.to,
    includeVoid: includeVoid.value ? "true" : undefined,
    cursor: report.nextCursor,
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={title}
        description={description}
        actions={<ExportLink href={exportHref} />}
      />

      <p className="text-sm text-muted-foreground">
        {messages.reports.common.period}:{" "}
        <span className="font-medium text-foreground">
          {formatDate(range.from)} – {formatDate(range.to)}
        </span>
      </p>

      <IndexListCard>
        <ReportFilterPanel>
          {context.isOwner ? (
            <OwnerOutletField outlets={context.outlets} value={outlet.outletId} />
          ) : null}
          <ReportRangeFields from={range.from} to={range.to} />
          <IncludeVoidField checked={includeVoid.value} />
        </ReportFilterPanel>

        <IndexListBody
          pagination={report.nextCursor ? <CursorPagination nextHref={nextHref} /> : undefined}
        >
          {invalid ? (
            <div className="p-3">
              <StatusAlert tone="warning">{messages.reports.common.invalidFilters}</StatusAlert>
            </div>
          ) : null}

          {report.data.mode === "aggregate" ? (
            <>
              <AggregateTable
                rows={report.data.rows}
                totals={report.data.totals}
                caption={messages.reports.workload.table.caption}
              />
              {report.data.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {messages.reports.workload.emptyDescription}
                </p>
              ) : null}

              {includeVoid.value && report.data.void ? (
                <section
                  aria-labelledby="workload-void-title"
                  className="space-y-3 rounded-xl border border-dashed p-4"
                >
                  <div className="space-y-1">
                    <h2 id="workload-void-title" className="text-base font-semibold">
                      {messages.reports.workload.void.title}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {messages.reports.workload.void.description}
                    </p>
                  </div>
                  <AggregateTable
                    rows={report.data.void.rows}
                    totals={report.data.void.totals}
                    caption={messages.reports.workload.void.title}
                  />
                </section>
              ) : null}
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">
                  {messages.reports.workload.table.mechanic}:{" "}
                  <span className="font-medium text-foreground">{report.data.mechanic.name}</span>
                </p>
              </div>
              <StatGrid>
                <StatCard
                  label={messages.reports.workload.summary.lineCount}
                  value={formatNumber(report.data.summary.lineCount)}
                  icon={ListChecks}
                />
                <StatCard
                  label={messages.reports.workload.summary.quantity}
                  value={formatQuantity(report.data.summary.quantity)}
                  icon={Gauge}
                />
              </StatGrid>

              {selfFinalRows.length > 0 ? (
                <SelfTable
                  rows={selfFinalRows}
                  caption={messages.reports.workload.selfTable.caption}
                />
              ) : null}

              {selfFinalRows.length === 0 && (!includeVoid.value || selfVoidRows.length === 0) ? (
                <p className="text-sm text-muted-foreground">
                  {messages.reports.workload.selfEmptyDescription}
                </p>
              ) : null}

              {includeVoid.value && selfVoidRows.length > 0 ? (
                <section
                  aria-labelledby="workload-self-void-title"
                  className="space-y-3 rounded-xl border border-dashed p-4"
                >
                  <div className="space-y-1">
                    <h2 id="workload-self-void-title" className="text-base font-semibold">
                      {messages.reports.workload.void.title}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {messages.reports.workload.void.description}
                    </p>
                  </div>
                  <SelfTable rows={selfVoidRows} caption={messages.reports.workload.void.title} />
                </section>
              ) : null}
            </>
          )}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
