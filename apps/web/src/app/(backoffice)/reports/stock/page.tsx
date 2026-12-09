import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Package, TriangleAlert } from "lucide-react";
import type { StockMovementReportRow, StockOnHandOutletRow } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatQuantity,
  formatSignedQuantity,
} from "@/lib/format";
import { messages } from "@/lib/messages";
import { getStockReport } from "@/server/services/reports/stock";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import {
  ExportLink,
  LowStockField,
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
  readEnumParam,
  resolveReportOutlet,
} from "@/components/reports/filters";
import { guardReport, loadReport } from "@/components/reports/guard";
import { movementTypeLabel } from "@/components/reports/labels";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
export const metadata: Metadata = { title: messages.reports.nav.stock };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  outletId?: string;
  view?: string;
  lowStock?: string;
  cursor?: string;
}>;

const stockViews = ["on-hand", "movements"] as const;

function OnHandTable({ rows }: { rows: StockOnHandOutletRow[] }) {
  return (
    <Table aria-label={messages.reports.stock.table.caption}>
      <TableCaption>{messages.reports.stock.table.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.stock.table.outlet}</TableHead>
          <TableHead>{messages.reports.stock.table.sku}</TableHead>
          <TableHead>{messages.reports.stock.table.name}</TableHead>
          <TableHead>{messages.reports.stock.table.unit}</TableHead>
          <TableHead className="text-right">{messages.reports.stock.table.onHand}</TableHead>
          <TableHead className="text-right">{messages.reports.stock.table.minimum}</TableHead>
          <TableHead>{messages.reports.stock.table.status}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={`${row.outlet.id}-${row.part.id}`}>
            <TableCell className="font-medium">
              <span className="block">{row.outlet.name}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{row.outlet.code}</span>
            </TableCell>
            <TableCell className="tabular-nums">{row.part.sku}</TableCell>
            <TableCell>{row.part.name}</TableCell>
            <TableCell className="text-muted-foreground">{row.part.unit}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatQuantity(row.quantityOnHand)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatQuantity(row.minimumQuantity)}
            </TableCell>
            <TableCell>
              <Badge variant={row.lowStock ? "outline" : "secondary"}>
                {row.lowStock
                  ? messages.reports.stock.table.lowStock
                  : messages.reports.stock.table.normal}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function MovementTable({ rows }: { rows: StockMovementReportRow[] }) {
  return (
    <Table aria-label={messages.reports.stock.movements.caption}>
      <TableCaption>{messages.reports.stock.movements.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.reports.stock.movements.date}</TableHead>
          <TableHead>{messages.reports.stock.movements.sku}</TableHead>
          <TableHead>{messages.reports.stock.movements.name}</TableHead>
          <TableHead>{messages.reports.stock.movements.type}</TableHead>
          <TableHead className="text-right">{messages.reports.stock.movements.delta}</TableHead>
          <TableHead className="text-right">{messages.reports.stock.movements.unitCost}</TableHead>
          <TableHead>{messages.reports.stock.movements.reference}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="whitespace-nowrap">{formatDateTime(row.createdAt)}</TableCell>
            <TableCell className="tabular-nums">{row.part.sku}</TableCell>
            <TableCell>{row.part.name}</TableCell>
            <TableCell>{movementTypeLabel(row.type)}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {formatSignedQuantity(row.quantityDelta)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatMoney(row.unitCost)}</TableCell>
            <TableCell className="text-muted-foreground">
              {row.referenceType ? (
                <span>
                  {row.referenceType}
                  {row.referenceId ? (
                    <span className="ml-1 font-mono text-xs">{row.referenceId.slice(0, 8)}</span>
                  ) : null}
                </span>
              ) : (
                messages.common.notAvailable
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function StockReportPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.reports.eyebrow}
          title={messages.reports.nav.stock}
          description={messages.reports.stock.subtitle}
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
  const view = readEnumParam(params.view, stockViews, "on-hand");
  const lowStock = readBooleanParam(params.lowStock);
  const invalid = range.invalid || outlet.invalid || view.invalid || lowStock.invalid;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;

  const guard = await guardReport(context.actor, "stock", outlet.outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/stock" />;
  }

  const consolidated = guard.scope.mode === "consolidated";
  const unsupported = consolidated && view.value === "movements";
  const result = unsupported
    ? null
    : await loadReport(() =>
        getStockReport(context.actor, guard.scope, {
          outletId: outlet.outletId,
          from: range.from,
          to: range.to,
          view: view.value,
          lowStock: lowStock.value,
          limit: 50,
          ...(cursor ? { cursor } : {}),
        }),
      );
  if (result && !result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/stock" />;
  }

  const report = result?.ok ? result.value : null;
  const exportHref = buildReportHref("/api/v1/reports/stock/export.xlsx", {
    outletId: outlet.outletId,
    from: range.from,
    to: range.to,
    view: view.value,
    lowStock: view.value === "on-hand" && lowStock.value ? "true" : undefined,
  });
  const nextHref = buildReportHref("/reports/stock", {
    outletId: context.isOwner ? outlet.outletId : undefined,
    from: range.from,
    to: range.to,
    view: view.value,
    lowStock: view.value === "on-hand" && lowStock.value ? "true" : undefined,
    cursor: report?.nextCursor,
  });
  const baseTabParams = {
    outletId: context.isOwner ? outlet.outletId : undefined,
    from: range.from,
    to: range.to,
  };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.nav.stock}
        description={messages.reports.stock.subtitle}
        actions={unsupported ? undefined : <ExportLink href={exportHref} />}
      />

      <nav aria-label={messages.reports.nav.stock} className="flex flex-wrap gap-2">
        <Button asChild variant={view.value === "on-hand" ? "secondary" : "ghost"}>
          <Link
            href={buildReportHref("/reports/stock", {
              ...baseTabParams,
              view: "on-hand",
              lowStock: lowStock.value ? "true" : undefined,
            })}
            aria-current={view.value === "on-hand" ? "page" : undefined}
          >
            {messages.reports.stock.tabs.onHand}
          </Link>
        </Button>
        <Button asChild variant={view.value === "movements" ? "secondary" : "ghost"}>
          <Link
            href={buildReportHref("/reports/stock", { ...baseTabParams, view: "movements" })}
            aria-current={view.value === "movements" ? "page" : undefined}
          >
            {messages.reports.stock.tabs.movements}
          </Link>
        </Button>
      </nav>

      <IndexListCard>
        <ReportFilterPanel keepParams={["view"]}>
          {context.isOwner ? (
            <OwnerOutletField outlets={context.outlets} value={outlet.outletId} />
          ) : null}
          <ReportRangeFields from={range.from} to={range.to} />
          {view.value === "on-hand" ? <LowStockField checked={lowStock.value} /> : null}
        </ReportFilterPanel>

        <IndexListBody
          pagination={report?.nextCursor ? <CursorPagination nextHref={nextHref} /> : undefined}
        >
          {invalid ? (
            <div className="p-3">
              <StatusAlert tone="warning">{messages.reports.common.invalidFilters}</StatusAlert>
            </div>
          ) : null}

          {unsupported ? (
            <StatusAlert tone="info" title={messages.reports.stock.selectOutletTitle}>
              {messages.reports.stock.selectOutletDescription}
            </StatusAlert>
          ) : null}

          {report && report.data.view === "on-hand" ? (
            report.data.mode === "consolidated" ? (
              <>
                <StatGrid>
                  <StatCard
                    label={messages.reports.stock.summary.partCount}
                    value={formatNumber(report.data.totals.partCount)}
                    icon={Package}
                  />
                  <StatCard
                    label={messages.reports.stock.summary.lowStockCount}
                    value={formatNumber(report.data.totals.lowStockCount)}
                    icon={TriangleAlert}
                  />
                </StatGrid>
                <div className="space-y-3">
                  <h2 className="text-base font-semibold">
                    {messages.reports.stock.consolidatedTitle}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {messages.reports.stock.consolidatedHint}
                  </p>
                  <Table aria-label={messages.reports.stock.table.caption}>
                    <TableCaption>{messages.reports.stock.table.caption}</TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{messages.reports.stock.table.outlet}</TableHead>
                        <TableHead className="text-right">
                          {messages.reports.stock.summary.partCount}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.reports.stock.summary.lowStockCount}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.data.outlets.map((row) => (
                        <TableRow key={row.outlet.id}>
                          <TableCell className="font-medium">
                            <span className="block">{row.outlet.name}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {row.outlet.code}
                            </span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(row.partCount)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(row.lowStockCount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-muted/40 font-semibold">
                        <TableCell>{messages.reports.common.total}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(report.data.totals.partCount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(report.data.totals.lowStockCount)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : (
              <>
                <StatGrid>
                  <StatCard
                    label={messages.reports.stock.summary.partCount}
                    value={formatNumber(report.data.summary.partCount)}
                    icon={Package}
                  />
                  <StatCard
                    label={messages.reports.stock.summary.lowStockCount}
                    value={formatNumber(report.data.summary.lowStockCount)}
                    icon={TriangleAlert}
                  />
                </StatGrid>
                <p className="text-sm text-muted-foreground">{messages.reports.stock.onHandHint}</p>
                {report.data.rows.length === 0 ? (
                  <EmptyState
                    illustration={lowStock.value ? "no-results" : "empty-no-data"}
                    title={
                      lowStock.value
                        ? messages.reports.stock.emptyFiltered
                        : messages.reports.stock.emptyOnHand
                    }
                    description={
                      lowStock.value
                        ? messages.reports.stock.emptyFilteredDescription
                        : messages.reports.stock.emptyOnHandDescription
                    }
                  />
                ) : (
                  <OnHandTable rows={report.data.rows} />
                )}
              </>
            )
          ) : null}

          {report && report.data.view === "movements" ? (
            <>
              <p className="text-sm text-muted-foreground">
                {messages.reports.stock.movementsHint}{" "}
                <span className="font-medium text-foreground">
                  {formatDate(range.from)} – {formatDate(range.to)}
                </span>
              </p>
              {report.data.rows.length === 0 ? (
                <EmptyState
                  title={messages.reports.stock.emptyMovements}
                  description={messages.reports.stock.emptyMovementsDescription}
                />
              ) : (
                <MovementTable rows={report.data.rows} />
              )}
            </>
          ) : null}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
