import Link from "next/link";
import { ArrowUpRight, Package, Truck } from "lucide-react";
import type { AgingBucketSummary, StockRow } from "@workshop/contracts";
import { formatDate, formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { bucketLabel } from "@/components/purchasing/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function EmptySection({ children }: { children: string }) {
  return (
    <p className="flex flex-1 items-center justify-center rounded-lg border border-dashed bg-muted/30 px-4 py-5 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function LowStockCard({
  count,
  rows,
  href,
  className,
}: {
  count: number;
  rows: StockRow[];
  href: string;
  className?: string;
}) {
  return (
    <Card data-slot="dashboard-low-stock" className={`h-full min-w-0 gap-0 ${className ?? ""}`}>
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Package className="size-4 text-muted-foreground" aria-hidden />
              {messages.dashboard.lowStock.title}
            </CardTitle>
            <CardDescription>{messages.dashboard.lowStock.description}</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link href={href}>{messages.dashboard.lowStock.open}</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {count === 0 ? (
          <EmptySection>{messages.dashboard.lowStock.empty}</EmptySection>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((row) => (
              <li key={row.part.id}>
                <Link
                  href={`${href}&q=${encodeURIComponent(row.part.sku)}`}
                  className="flex items-start justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{row.part.name}</span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">
                      {row.part.sku}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {messages.dashboard.lowStock.availability
                      .replace("{onHand}", `${formatQuantity(row.quantityOnHand)} ${row.part.unit}`)
                      .replace(
                        "{minimum}",
                        `${formatQuantity(row.minimumQuantity)} ${row.part.unit}`,
                      )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {count > rows.length ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {messages.dashboard.lowStock.more.replace("{count}", formatNumber(count - rows.length))}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PayablesAgingCard({
  totalOutstanding,
  totalPayables,
  buckets,
  asOf,
  href,
  className,
}: {
  totalOutstanding: string;
  totalPayables: number;
  buckets: AgingBucketSummary[];
  asOf: string;
  href: string;
  className?: string;
}) {
  return (
    <Card
      data-slot="dashboard-payables-aging"
      className={`h-full min-w-0 gap-0 ${className ?? ""}`}
    >
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Truck className="size-4 text-muted-foreground" aria-hidden />
              {messages.dashboard.payables.title}
            </CardTitle>
            <CardDescription>{messages.dashboard.payables.description}</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link href={href}>{messages.dashboard.payables.open}</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col space-y-3 pt-4">
        {totalPayables === 0 ? (
          <EmptySection>{messages.dashboard.payables.empty}</EmptySection>
        ) : (
          <>
            <div className="flex items-end justify-between gap-3 border-b pb-3">
              <p className="text-xs font-medium text-muted-foreground">
                {messages.dashboard.payables.total}
              </p>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(totalOutstanding)}</p>
            </div>
            <ul className="flex flex-1 flex-col justify-between gap-1">
              {buckets.map((bucket) => (
                <li key={bucket.bucket}>
                  <Link
                    href={`${href}?bucket=${bucket.bucket}`}
                    className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted/40"
                  >
                    <span className="min-w-0 truncate">{bucketLabel(bucket.bucket)}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground">
                      {messages.dashboard.payables.bucketCount.replace(
                        "{count}",
                        formatNumber(bucket.payableCount),
                      )}
                      <span className="font-semibold text-foreground">
                        {formatMoney(bucket.outstanding)}
                      </span>
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="shrink-0 border-t pt-3 text-xs text-muted-foreground">
              {messages.dashboard.stats.todayLabel}: {formatDate(asOf)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
