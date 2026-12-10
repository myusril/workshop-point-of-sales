import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { RevenueSparkline } from "@/components/dashboard/sparkline";
import type { TrendPoint } from "@/components/dashboard/trend-chart";

export function TodayHero({
  revenue,
  transactionCount,
  average,
  points,
  weekRevenue,
  weekTransactions,
  reportHref,
  unavailable,
  className,
}: {
  revenue: string;
  transactionCount: number;
  average: string | null;
  points: TrendPoint[];
  weekRevenue: string;
  weekTransactions: number;
  reportHref: string;
  unavailable: boolean;
  className?: string;
}) {
  const hasSales = transactionCount > 0;

  return (
    <Card
      data-slot="dashboard-today"
      className={cn(
        "relative min-w-0 gap-0 overflow-hidden border-panel bg-panel py-0 text-panel-foreground shadow-none md:col-span-2 xl:col-span-8",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="block h-0.5 w-8 bg-primary" aria-hidden />
          <p className="mt-3 text-sm font-medium text-panel-muted">
            {messages.dashboard.today.label}
          </p>
          <p className="mt-1 text-[2.75rem] leading-none font-semibold tracking-tight tabular-nums sm:text-5xl xl:text-[3.5rem]">
            {unavailable ? messages.common.notAvailable : revenue}
          </p>
          <p className="mt-3 text-sm text-panel-muted tabular-nums">
            {unavailable
              ? messages.dashboard.stats.unavailableHint
              : hasSales
                ? messages.dashboard.today.ledger
                    .replace("{count}", formatNumber(transactionCount))
                    .replace("{average}", average ?? messages.common.notAvailable)
                : messages.dashboard.today.empty}
          </p>
        </div>

        <div className="w-full shrink-0 lg:w-60">
          <RevenueSparkline points={points} />
          <p className="mt-2 text-xs text-panel-muted tabular-nums">
            <span className="font-medium text-panel-foreground">{weekRevenue}</span>
            {" · "}
            {formatNumber(weekTransactions)} {messages.dashboard.trend.transactionUnit}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3 sm:px-6">
        <p className="text-xs text-panel-muted">
          {messages.dashboard.today.sparklineLabel} · {messages.dashboard.periodToday}
        </p>
        <Link
          href={reportHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-panel-foreground"
        >
          {messages.dashboard.today.report}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
