import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, ArrowUpRight, ReceiptText, Wallet } from "lucide-react";
import { agingQuerySchema, uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getAgingReport } from "@/server/services/aging";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import {
  FilterSearchField,
  FilterSelectField,
  IndexFilterBar,
  IndexListBody,
  IndexListCard,
} from "@/components/filters";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { TableAction } from "@/components/table-action";
import { ExportLink } from "@/components/reports/report-controls";
import { buildReportHref, reportHrefWithoutOutlet } from "@/components/reports/filters";
import { guardReport } from "@/components/reports/guard";
import { StatCard, StatGrid } from "@/components/stat-card";
import {
  AgingBucketBadge,
  bucketLabel,
  daysOverdueLabel,
  PayableStatusBadge,
} from "@/components/purchasing/status";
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
export const metadata: Metadata = { title: messages.pages.aging };

type SearchParams = Promise<{
  bucket?: string;
  q?: string;
  supplierId?: string;
  cursor?: string;
  outletId?: string;
}>;

const bucketKeys = [
  "current",
  "overdue_1_30",
  "overdue_31_60",
  "overdue_61_90",
  "overdue_90_plus",
] as const;

function agingHref(filters: {
  bucket: string;
  q: string;
  supplierId: string;
  cursor?: string;
}): string {
  const params = new URLSearchParams();
  if (filters.bucket !== "all") params.set("bucket", filters.bucket);
  if (filters.q) params.set("q", filters.q);
  if (filters.supplierId) params.set("supplierId", filters.supplierId);
  if (filters.cursor) params.set("cursor", filters.cursor);
  const query = params.toString();
  return query ? `/purchasing/aging?${query}` : "/purchasing/aging";
}

export default async function AgingPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.aging.title}
          description={messages.purchasing.aging.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const params = await searchParams;
  const legacyHref = reportHrefWithoutOutlet("/purchasing/aging", params);
  if (legacyHref) redirect(legacyHref);

  const outletId = context.activeOutlet.id;
  const guard = await guardReport(context.actor, "payables-aging", outletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    return notFound();
  }
  if (guard.scope.mode !== "outlet") notFound();
  const selectedOutletId = guard.scope.outlets[0]!.id;

  const q = (params.q ?? "").trim().slice(0, 120);
  const supplierId =
    params.supplierId && uuidSchema.safeParse(params.supplierId).success ? params.supplierId : "";
  const parsed = agingQuerySchema.safeParse({
    bucket: params.bucket ?? "all",
    ...(q ? { q } : {}),
    ...(supplierId ? { supplierId } : {}),
    cursor: params.cursor,
    limit: 20,
  });
  const query = parsed.success
    ? parsed.data
    : agingQuerySchema.parse({ bucket: "all", limit: 20, ...(q ? { q } : {}) });
  const bucket = query.bucket;

  const [suppliers, report] = await Promise.all([
    listSuppliersPage(context.actor, selectedOutletId, { status: "all", limit: 100 }),
    getAgingReport(context.actor, selectedOutletId, query),
  ]);
  const filtered = bucket !== "all" || q !== "" || supplierId !== "";
  const exportHref = buildReportHref("/api/v1/reports/payables-aging/export.xlsx", {
    outletId,
    bucket: bucket === "all" ? undefined : bucket,
    supplierId: supplierId || undefined,
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.purchasing.eyebrow}
        title={messages.purchasing.aging.title}
        description={messages.purchasing.aging.subtitle}
        actions={<ExportLink href={exportHref} hint={messages.reports.aging.exportHint} />}
      />

      <StatGrid>
        <StatCard
          label={messages.purchasing.aging.asOf}
          value={formatDate(report.data.asOf)}
          icon={CalendarDays}
        />
        <StatCard
          label={messages.purchasing.aging.totalPayables}
          value={formatNumber(report.data.totalPayables)}
          icon={ReceiptText}
        />
        <StatCard
          label={messages.purchasing.aging.totalOutstanding}
          value={formatMoney(report.data.totalOutstanding)}
          icon={Wallet}
        />
      </StatGrid>

      <StatGrid>
        {report.data.buckets.map((summary) => {
          const active = bucket === summary.bucket;
          return (
            <StatCard
              key={summary.bucket}
              href={agingHref({ bucket: summary.bucket, q, supplierId })}
              selected={active}
              label={bucketLabel(summary.bucket)}
              value={formatMoney(summary.outstanding)}
              hint={`${messages.purchasing.aging.payableCount.replace(
                "{count}",
                formatNumber(summary.payableCount),
              )} · ${messages.purchasing.aging.bucketTotal.replace(
                "{total}",
                formatMoney(summary.total),
              )}`}
            />
          );
        })}
      </StatGrid>

      <IndexListCard>
        <IndexFilterBar label={messages.filters.label}>
          <FilterSearchField
            id="aging-search"
            name="q"
            label={messages.purchasing.aging.searchLabel}
            value={q}
            placeholder={messages.purchasing.aging.searchPlaceholder}
          />
          <FilterSelectField
            id="aging-bucket"
            name="bucket"
            label={messages.purchasing.aging.filterLabel}
            value={bucket}
            options={[
              { value: "all", label: messages.purchasing.bucket.all },
              ...bucketKeys.map((key) => ({
                value: key,
                label: messages.purchasing.bucket[key],
              })),
            ]}
          />
          <FilterSelectField
            id="aging-supplier"
            name="supplierId"
            label={messages.purchasing.aging.supplier}
            value={supplierId}
            defaultValue=""
            placeholder={messages.purchasing.aging.supplierAll}
            options={suppliers.data.map((supplier) => ({
              value: supplier.id,
              label: supplier.name,
            }))}
          />
        </IndexFilterBar>

        <IndexListBody
          pagination={
            report.nextCursor ? (
              <CursorPagination
                nextHref={agingHref({
                  bucket,
                  q,
                  supplierId,
                  cursor: report.nextCursor,
                })}
              />
            ) : undefined
          }
        >
          {report.data.payables.length === 0 ? (
            <EmptyState
              illustration={filtered ? "no-results" : "empty-no-data"}
              title={messages.purchasing.aging.emptyTitle}
              description={messages.purchasing.aging.emptyDescription}
              action={
                filtered ? (
                  <Button asChild variant="outline">
                    <Link href="/purchasing/aging">{messages.common.reset}</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table aria-label={messages.purchasing.aging.table.caption}>
              <TableCaption>{messages.purchasing.aging.table.caption}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.purchasing.aging.table.invoice}</TableHead>
                  <TableHead>{messages.purchasing.aging.table.supplier}</TableHead>
                  <TableHead>{messages.purchasing.aging.table.order}</TableHead>
                  <TableHead>{messages.purchasing.aging.table.due}</TableHead>
                  <TableHead>{messages.purchasing.aging.table.days}</TableHead>
                  <TableHead>{messages.purchasing.aging.table.bucket}</TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.aging.table.total}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.aging.table.paid}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.aging.table.outstanding}
                  </TableHead>
                  <TableHead>{messages.purchasing.aging.table.status}</TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.aging.table.action}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.data.payables.map((payable) => (
                  <TableRow key={payable.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/purchasing/payables/${payable.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {payable.invoiceNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{payable.supplier.name}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {payable.purchaseOrder.poNumber}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDate(payable.dueDate)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {daysOverdueLabel(payable.daysOverdue)}
                    </TableCell>
                    <TableCell>
                      <AgingBucketBadge bucket={payable.bucket} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(payable.total)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(payable.paidAmount)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatMoney(payable.outstanding)}
                    </TableCell>
                    <TableCell>
                      <PayableStatusBadge status={payable.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <TableAction href={`/purchasing/payables/${payable.id}`} icon={ArrowUpRight}>
                        {messages.common.open}
                      </TableAction>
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
