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
  reportHrefWithoutOutlet,
} from "@/components/reports/filters";
import { guardReport, loadReport } from "@/components/reports/guard";
import { movementTypeLabel } from "@/components/reports/labels";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
import { CursorPagination } from "@/components/cursor-pagination";
import { cn } from "@/lib/utils";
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

const tabClassName =
  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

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
  const legacyHref = reportHrefWithoutOutlet("/reports/stock", params);
  if (legacyHref) redirect(legacyHref);

  const outletId = context.activeOutlet.id;
  const range = parseReportRange(params);
  const view = readEnumParam(params.view, stockViews, "on-hand");
  const lowStock = readBooleanParam(params.lowStock);
  const invalid = range.invalid || view.invalid || lowStock.invalid;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;

  const guard = await guardReport(context.actor, "stock", outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    if (guard.status === 404) notFound();
    return <ReportError code={guard.code} retryHref="/reports/stock" />;
  }

  const result = await loadReport(() =>
    getStockReport(context.actor, guard.scope, {
      outletId,
      from: range.from,
      to: range.to,
      view: view.value,
      lowStock: lowStock.value,
      limit: 50,
      ...(cursor ? { cursor } : {}),
    }),
  );
  if (!result.ok) {
    if (result.status === 403) return <AccessDenied />;
    if (result.status === 404) notFound();
    return <ReportError code={result.code} retryHref="/reports/stock" />;
  }

  const report = result.value;
  if (report.data.mode !== "outlet") notFound();

  const exportHref = buildReportHref("/api/v1/reports/stock/export.xlsx", {
    outletId,
    from: range.from,
    to: range.to,
    view: view.value,
    lowStock: view.value === "on-hand" && lowStock.value ? "true" : undefined,
  });
  const nextHref = buildReportHref("/reports/stock", {
    from: range.from,
    to: range.to,
    view: view.value,
    lowStock: view.value === "on-hand" && lowStock.value ? "true" : undefined,
    cursor: report.nextCursor,
  });
  const baseTabParams = { from: range.from, to: range.to };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.nav.stock}
        description={messages.reports.stock.subtitle}
        actions={<ExportLink href={exportHref} />}
      />

      {report.data.view === "on-hand" ? (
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
      ) : null}

      <IndexListCard>
        <nav
          aria-label={messages.reports.stock.tabs.label}
          data-slot="report-view-tabs"
          className="flex items-center gap-2 border-b bg-muted/30 px-3 py-2"
        >
          <div className="inline-flex rounded-lg bg-muted p-0.5">
            <Link
              href={buildReportHref("/reports/stock", {
                ...baseTabParams,
                view: "on-hand",
                lowStock: lowStock.value ? "true" : undefined,
              })}
              aria-current={view.value === "on-hand" ? "page" : undefined}
              data-active={view.value === "on-hand" ? "true" : undefined}
              className={cn(
                tabClassName,
                view.value === "on-hand"
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              {messages.reports.stock.tabs.onHand}
            </Link>
            <Link
              href={buildReportHref("/reports/stock", { ...baseTabParams, view: "movements" })}
              aria-current={view.value === "movements" ? "page" : undefined}
              data-active={view.value === "movements" ? "true" : undefined}
              className={cn(
                tabClassName,
                view.value === "movements"
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              {messages.reports.stock.tabs.movements}
            </Link>
          </div>
        </nav>

        <ReportFilterPanel keepParams={["view"]} className="p-4">
          <ReportRangeFields from={range.from} to={range.to} />
          {view.value === "on-hand" ? <LowStockField checked={lowStock.value} /> : null}
        </ReportFilterPanel>

        <IndexListBody
          className="px-4 py-4 [&_[data-slot=table-container]]:-mx-4"
          pagination={report.nextCursor ? <CursorPagination nextHref={nextHref} /> : undefined}
        >
          {invalid ? (
            <StatusAlert tone="warning" className="mb-4">
              {messages.reports.common.invalidFilters}
            </StatusAlert>
          ) : null}

          {report.data.view === "on-hand" ? (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
                {messages.reports.stock.onHandHint}
              </p>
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
          ) : (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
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
          )}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
