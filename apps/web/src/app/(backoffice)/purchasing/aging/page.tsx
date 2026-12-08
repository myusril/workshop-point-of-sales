import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Search } from "lucide-react";
import { agingQuerySchema, uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getAgingReport } from "@/server/services/aging";
import { getPayablesAgingReport } from "@/server/services/reports/payables-aging";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { ExportLink } from "@/components/reports/report-controls";
import { buildReportHref } from "@/components/reports/filters";
import { guardReport } from "@/components/reports/guard";
import { StatusAlert } from "@/components/status-alert";
import {
  AgingBucketBadge,
  bucketLabel,
  daysOverdueLabel,
  PayableStatusBadge,
} from "@/components/purchasing/status";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  outletId?: string;
  cursor?: string;
}): string {
  const params = new URLSearchParams();
  if (filters.bucket !== "all") params.set("bucket", filters.bucket);
  if (filters.q) params.set("q", filters.q);
  if (filters.supplierId) params.set("supplierId", filters.supplierId);
  if (filters.outletId) params.set("outletId", filters.outletId);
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
  const requestedOutletId = params.outletId ?? context.activeOutlet.id;
  const guard = await guardReport(context.actor, "payables-aging", requestedOutletId);
  if (!guard.ok) {
    if (guard.status === 403) return <AccessDenied />;
    return notFound();
  }
  const consolidated = guard.scope.mode === "consolidated";
  const selectedOutletId = consolidated
    ? "all"
    : (guard.scope.outlets[0]?.id ?? context.activeOutlet.id);
  const q = consolidated ? "" : (params.q ?? "").trim().slice(0, 120);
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

  const suppliersPromise = listSuppliersPage(
    context.actor,
    consolidated ? context.activeOutlet.id : selectedOutletId,
    { status: "all", limit: 100 },
  );
  const consolidatedReport = consolidated
    ? await getPayablesAgingReport(context.actor, guard.scope, {
        outletId: "all",
        bucket: query.bucket,
        limit: 20,
        ...(supplierId ? { supplierId } : {}),
      })
    : null;
  const report = consolidated ? null : await getAgingReport(context.actor, selectedOutletId, query);
  const suppliers = await suppliersPromise;
  const filtered = bucket !== "all" || q !== "" || supplierId !== "" || consolidated;
  const consolidatedData =
    consolidatedReport && "totals" in consolidatedReport.data ? consolidatedReport.data : null;

  const asOf = consolidatedData?.asOf ?? report?.data.asOf ?? "";
  const totalPayables = consolidatedData?.totals.totalPayables ?? report?.data.totalPayables ?? 0;
  const totalOutstanding =
    consolidatedData?.totals.totalOutstanding ?? report?.data.totalOutstanding ?? "0.00";
  const bucketSummaries = consolidatedData?.totals.buckets ?? report?.data.buckets ?? [];
  const exportHref = buildReportHref("/api/v1/reports/payables-aging/export.xlsx", {
    outletId: selectedOutletId,
    bucket: bucket === "all" ? undefined : bucket,
    supplierId: supplierId || undefined,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={messages.purchasing.eyebrow}
        title={messages.purchasing.aging.title}
        description={messages.purchasing.aging.subtitle}
        actions={<ExportLink href={exportHref} hint={messages.reports.aging.exportHint} />}
      />

      <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
        <p>
          <span className="text-muted-foreground">{messages.purchasing.aging.asOf}: </span>
          <span className="font-medium">{formatDate(asOf)}</span>
        </p>
        <p>
          <span className="text-muted-foreground">{messages.purchasing.aging.totalPayables}: </span>
          <span className="font-medium tabular-nums">{formatNumber(totalPayables)}</span>
        </p>
        <p>
          <span className="text-muted-foreground">
            {messages.purchasing.aging.totalOutstanding}:{" "}
          </span>
          <span className="font-semibold tabular-nums">{formatMoney(totalOutstanding)}</span>
        </p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {bucketSummaries.map((summary) => {
          const active = bucket === summary.bucket;
          return (
            <Link
              key={summary.bucket}
              href={agingHref({
                bucket: summary.bucket,
                q,
                supplierId,
                outletId: consolidated ? "all" : selectedOutletId,
              })}
              aria-current={active ? "page" : undefined}
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Card
                className={
                  active
                    ? "h-full border-accent-foreground/50 ring-1 ring-accent-foreground/30"
                    : "h-full transition-colors hover:bg-muted/30"
                }
              >
                <CardHeader className="gap-1 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {bucketLabel(summary.bucket)}
                  </p>
                  <CardTitle className="text-xl tabular-nums">
                    {formatMoney(summary.outstanding)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 p-4 pt-0 text-xs text-muted-foreground">
                  <p>
                    {messages.purchasing.aging.payableCount.replace(
                      "{count}",
                      formatNumber(summary.payableCount),
                    )}
                  </p>
                  <p className="tabular-nums">
                    {messages.purchasing.aging.bucketTotal.replace(
                      "{total}",
                      formatMoney(summary.total),
                    )}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card className="p-0">
        <form method="get" role="search" className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-5">
          {context.isOwner ? (
            <div className="space-y-1.5">
              <Label htmlFor="aging-outlet">{messages.reports.aging.selectorLabel}</Label>
              <Select name="outletId" defaultValue={consolidated ? "all" : selectedOutletId}>
                <SelectTrigger id="aging-outlet" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{messages.reports.aging.consolidated}</SelectItem>
                  {context.outlets.map((outlet) => (
                    <SelectItem key={outlet.id} value={outlet.id}>
                      {outlet.code} · {outlet.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {!consolidated ? (
            <div className="space-y-1.5">
              <Label htmlFor="aging-search">{messages.purchasing.aging.searchLabel}</Label>
              <Input
                id="aging-search"
                name="q"
                type="search"
                defaultValue={q}
                maxLength={120}
                placeholder={messages.purchasing.aging.searchPlaceholder}
              />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="aging-bucket">{messages.purchasing.aging.filterLabel}</Label>
            <Select name="bucket" defaultValue={bucket}>
              <SelectTrigger id="aging-bucket" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{messages.purchasing.bucket.all}</SelectItem>
                {bucketKeys.map((key) => (
                  <SelectItem key={key} value={key}>
                    {messages.purchasing.bucket[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="aging-supplier">{messages.purchasing.aging.supplier}</Label>
            <Select name="supplierId" defaultValue={supplierId || undefined}>
              <SelectTrigger id="aging-supplier" className="h-10 w-full">
                <SelectValue placeholder={messages.purchasing.aging.supplierAll} />
              </SelectTrigger>
              <SelectContent>
                {suppliers.data.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.purchasing.aging.apply}
            </Button>
            {filtered ? (
              <Button asChild variant="ghost">
                <Link href="/purchasing/aging">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {consolidated ? (
        <div className="space-y-4">
          {consolidatedData ? (
            <Table aria-label={messages.reports.aging.bucketTableCaption}>
              <TableCaption>{messages.reports.aging.bucketTableCaption}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.reports.aging.outlet}</TableHead>
                  {bucketKeys.map((key) => (
                    <TableHead key={key} className="text-right">
                      {messages.purchasing.bucket[key]}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">{messages.reports.aging.payables}</TableHead>
                  <TableHead className="text-right">{messages.reports.aging.outstanding}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {consolidatedData.outlets.map((row) => (
                  <TableRow key={row.outlet.id}>
                    <TableCell className="font-medium">
                      <span className="block">{row.outlet.name}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {row.outlet.code}
                      </span>
                    </TableCell>
                    {bucketKeys.map((key) => (
                      <TableCell key={key} className="text-right tabular-nums">
                        {formatMoney(
                          row.buckets.find((summary) => summary.bucket === key)?.outstanding ??
                            "0.00",
                        )}
                      </TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.totalPayables)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.totalOutstanding)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/40 font-semibold">
                  <TableCell>{messages.reports.common.total}</TableCell>
                  {bucketKeys.map((key) => (
                    <TableCell key={key} className="text-right tabular-nums">
                      {formatMoney(
                        consolidatedData.totals.buckets.find((summary) => summary.bucket === key)
                          ?.outstanding ?? "0.00",
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(consolidatedData.totals.totalPayables)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(consolidatedData.totals.totalOutstanding)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          ) : null}
          <StatusAlert tone="info" title={messages.reports.aging.selectOutletTitle}>
            <p>{messages.reports.aging.selectOutletDescription}</p>
            <Button asChild variant="outline" size="sm" className="mt-2">
              <Link
                href={agingHref({
                  bucket,
                  q: "",
                  supplierId,
                  outletId: context.activeOutlet.id,
                })}
              >
                {messages.reports.aging.selectOutletTitle}
              </Link>
            </Button>
          </StatusAlert>
        </div>
      ) : report && report.data.payables.length === 0 ? (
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
      ) : report ? (
        <>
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
                <TableHead className="text-right">{messages.purchasing.aging.table.paid}</TableHead>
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
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/purchasing/payables/${payable.id}`}>
                        {messages.common.open}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {report.nextCursor ? (
            <CursorPagination
              nextHref={agingHref({
                bucket,
                q,
                supplierId,
                outletId: selectedOutletId,
                cursor: report.nextCursor,
              })}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
