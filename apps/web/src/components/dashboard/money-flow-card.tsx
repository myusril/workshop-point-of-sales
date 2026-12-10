import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { RevenueLineTypeRow, RevenueMethodRow } from "@workshop/contracts";
import { formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { paymentMethodLabel, revenueLineTypeLabel } from "@/components/reports/labels";
import { SalesTrendChart, type TrendPoint } from "@/components/dashboard/trend-chart";
import { Card } from "@/components/ui/card";
import { ReportError } from "@/components/reports/report-controls";

function share(amount: string, total: string): number {
  const numericAmount = Number(amount);
  const numericTotal = Number(total);
  if (!Number.isFinite(numericAmount) || !Number.isFinite(numericTotal) || numericTotal <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (numericAmount / numericTotal) * 100));
}

function ShareRow({
  label,
  amount,
  total,
  meta,
}: {
  label: string;
  amount: string;
  total: string;
  meta: string;
}) {
  const percent = share(amount, total);
  return (
    <li className="flex min-w-0 flex-col gap-1 py-2 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(amount)}</span>
      </div>
      <div className="flex items-center gap-2">
        <div aria-hidden className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-border/70">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
          {percent.toLocaleString("id-ID", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })}
          %
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{meta}</p>
    </li>
  );
}

export function MoneyFlowCard({
  points,
  totalRevenue,
  totalTransactions,
  methods,
  lineTypes,
  paymentTotal,
  lineTotal,
  showComposition,
  compositionError,
  reportHref,
  className,
}: {
  points: TrendPoint[];
  totalRevenue: string;
  totalTransactions: number;
  methods: RevenueMethodRow[];
  lineTypes: RevenueLineTypeRow[];
  paymentTotal: string;
  lineTotal: string;
  showComposition: boolean;
  compositionError?: string | null;
  reportHref: string;
  className?: string;
}) {
  const hasTrend = totalTransactions > 0;
  const activeMethods =
    Number(paymentTotal) > 0
      ? methods.filter((method) => method.paymentCount > 0 || Number(method.amount) > 0)
      : [];
  const activeLines =
    Number(lineTotal) > 0
      ? lineTypes.filter((line) => line.lineCount > 0 || Number(line.amount) > 0)
      : [];

  return (
    <Card
      data-slot="dashboard-money-flow"
      className={cn(
        "min-w-0 gap-0 border bg-paper py-0 text-paper-foreground shadow-none md:col-span-2 xl:col-span-8",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.money.title}
          </h2>
          <p className="text-xs text-muted-foreground">{messages.dashboard.money.description}</p>
        </div>
        <Link
          href={reportHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {messages.dashboard.money.open}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div
        className={cn(
          "grid min-w-0 flex-1 gap-0",
          showComposition && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]",
        )}
      >
        <section aria-labelledby="dashboard-money-trend-heading" className="min-w-0 px-5 py-4">
          <h3 id="dashboard-money-trend-heading" className="text-sm font-semibold">
            {messages.dashboard.money.trend}
          </h3>
          {hasTrend ? (
            <SalesTrendChart
              points={points}
              totalRevenue={totalRevenue}
              totalTransactions={totalTransactions}
              className="mt-3"
            />
          ) : (
            <p className="mt-3 flex min-h-40 items-center justify-center text-center text-sm text-muted-foreground">
              {messages.dashboard.trend.empty}
            </p>
          )}
        </section>

        {showComposition ? (
          <section
            aria-labelledby="dashboard-composition-title"
            className="min-w-0 border-t px-5 py-4 lg:border-t-0 lg:border-l"
          >
            <h3 id="dashboard-composition-title" className="text-sm font-semibold">
              {messages.dashboard.composition.description}
            </h3>
            {compositionError ? (
              <div className="mt-3">
                <ReportError code={compositionError} retryHref="/dashboard" />
              </div>
            ) : (
              <div className="mt-2 divide-y divide-border/70">
                <section aria-labelledby="dashboard-methods-heading" className="pb-2">
                  <h4
                    id="dashboard-methods-heading"
                    className="py-2 text-xs font-medium text-muted-foreground"
                  >
                    {messages.dashboard.money.methods}
                  </h4>
                  {activeMethods.length > 0 ? (
                    <ul>
                      {activeMethods.map((method) => (
                        <ShareRow
                          key={method.method}
                          label={paymentMethodLabel(method.method)}
                          amount={method.amount}
                          total={paymentTotal}
                          meta={messages.dashboard.composition.paymentCount.replace(
                            "{count}",
                            formatNumber(method.paymentCount),
                          )}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-xs text-muted-foreground">
                      {messages.dashboard.composition.empty}
                    </p>
                  )}
                </section>
                <section aria-labelledby="dashboard-lines-heading" className="pt-2">
                  <h4
                    id="dashboard-lines-heading"
                    className="py-2 text-xs font-medium text-muted-foreground"
                  >
                    {messages.dashboard.money.lines}
                  </h4>
                  {activeLines.length > 0 ? (
                    <ul>
                      {activeLines.map((line) => (
                        <ShareRow
                          key={line.lineType}
                          label={revenueLineTypeLabel(line.lineType)}
                          amount={line.amount}
                          total={lineTotal}
                          meta={`${messages.dashboard.composition.lineCount.replace(
                            "{count}",
                            formatNumber(line.lineCount),
                          )} · ${formatQuantity(line.quantity)}`}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-xs text-muted-foreground">
                      {messages.dashboard.composition.linesEmpty}
                    </p>
                  )}
                </section>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </Card>
  );
}
