import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { AgingBucketSummary, StockRow } from "@workshop/contracts";
import { formatDate, formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { bucketLabel } from "@/components/purchasing/status";
import { Card } from "@/components/ui/card";

const BUCKET_BAR: Record<string, string> = {
  current: "bg-foreground/20",
  overdue_1_30: "bg-primary/45",
  overdue_31_60: "bg-primary",
  overdue_61_90: "bg-destructive/60",
  overdue_90_plus: "bg-destructive",
};

function EmptyLine({ children }: { children: string }) {
  return <p className="py-4 text-sm text-muted-foreground">{children}</p>;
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
    <Card
      data-slot="dashboard-low-stock"
      className={cn(
        "min-w-0 gap-0 self-start border bg-paper py-0 text-paper-foreground shadow-none",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2 border-b px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.ledgerStock.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {messages.dashboard.ledgerStock.description}
          </p>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {messages.dashboard.ledgerStock.open}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {count === 0 ? (
        <div className="px-5">
          <EmptyLine>{messages.dashboard.ledgerStock.empty}</EmptyLine>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-5">
          <p className="pt-3 text-sm font-medium tabular-nums">{formatNumber(count)} part</p>
          <ul className="mt-1 flex-1 divide-y divide-border/70">
            {rows.map((row) => (
              <li key={row.part.id}>
                <Link
                  href={`${href}&q=${encodeURIComponent(row.part.sku)}`}
                  className="flex items-start justify-between gap-3 py-2.5 transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{row.part.name}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {row.part.sku}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {formatQuantity(row.quantityOnHand)} / {formatQuantity(row.minimumQuantity)}{" "}
                    {row.part.unit}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {count > rows.length ? (
            <p className="border-t py-2 text-xs text-muted-foreground">
              {messages.dashboard.ledgerStock.more.replace(
                "{count}",
                formatNumber(count - rows.length),
              )}
            </p>
          ) : null}
        </div>
      )}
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
  const total = buckets.reduce((sum, bucket) => sum + Math.max(0, Number(bucket.outstanding)), 0);
  const segments = buckets.filter((bucket) => Number(bucket.outstanding) > 0);

  return (
    <Card
      data-slot="dashboard-payables-aging"
      className={cn(
        "min-w-0 gap-0 self-start border bg-paper py-0 text-paper-foreground shadow-none",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2 border-b px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.ledgerPayables.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {messages.dashboard.ledgerPayables.description}
          </p>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {messages.dashboard.ledgerPayables.open}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {totalPayables === 0 ? (
        <div className="px-5">
          <EmptyLine>{messages.dashboard.ledgerPayables.empty}</EmptyLine>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-5 py-3">
          <div className="flex items-end justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {messages.dashboard.ledgerPayables.total}
            </p>
            <p className="text-lg font-semibold tracking-tight tabular-nums">
              {formatMoney(totalOutstanding)}
            </p>
          </div>

          <div
            aria-hidden
            className="mt-2 flex h-1.5 min-w-0 overflow-hidden rounded-full bg-border/70"
          >
            {segments.map((bucket) => (
              <span
                key={bucket.bucket}
                className={BUCKET_BAR[bucket.bucket] ?? "bg-foreground/30"}
                style={{ width: `${total > 0 ? (Number(bucket.outstanding) / total) * 100 : 0}%` }}
              />
            ))}
          </div>

          <ul className="mt-2 flex-1 divide-y divide-border/70">
            {buckets.map((bucket) => (
              <li key={bucket.bucket}>
                <Link
                  href={`${href}?bucket=${bucket.bucket}`}
                  className="flex items-center justify-between gap-3 py-2 text-sm transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        BUCKET_BAR[bucket.bucket] ?? "bg-foreground/30",
                      )}
                    />
                    <span className="min-w-0 truncate">{bucketLabel(bucket.bucket)}</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-2 text-xs text-muted-foreground tabular-nums">
                    {formatNumber(bucket.payableCount)}
                    <span className="text-sm font-medium text-foreground">
                      {formatMoney(bucket.outstanding)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="border-t py-2 text-xs text-muted-foreground">
            {messages.dashboard.stats.todayLabel}: {formatDate(asOf)}
          </p>
        </div>
      )}
    </Card>
  );
}
