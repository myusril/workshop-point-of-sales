import { formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";

export type TrendPoint = {
  date: string;
  label: string;
  revenue: string;
  transactionCount: number;
};

const CHART_HEIGHT = 100;
const TOP_PADDING = 6;
const BOTTOM_PADDING = 2;

/**
 * Dependency-free seven-day revenue line. Amounts come from the existing daily
 * sales service; the visual scale is per-window, so every value is also exposed
 * as text in the accessible summary below the chart.
 */
export function SalesTrendChart({
  points,
  totalRevenue,
  totalTransactions,
  className,
}: {
  points: TrendPoint[];
  totalRevenue: string;
  totalTransactions: number;
  className?: string;
}) {
  const values = points.map((point) => Number(point.revenue));
  const maximum = Math.max(1, ...values);
  const coordinates = values.map((value, index) => ({
    x: points.length > 1 ? (index / (points.length - 1)) * 100 : 50,
    y:
      CHART_HEIGHT -
      BOTTOM_PADDING -
      (Math.max(0, value) / maximum) * (CHART_HEIGHT - TOP_PADDING - BOTTOM_PADDING),
  }));
  const line = coordinates
    .map((coordinate) => `${coordinate.x.toFixed(2)},${coordinate.y.toFixed(2)}`)
    .join(" ");
  const lastX = coordinates.at(-1)?.x ?? 100;
  const area = [
    `M0,${CHART_HEIGHT}`,
    ...coordinates.map((coordinate) => `L${coordinate.x.toFixed(2)},${coordinate.y.toFixed(2)}`),
    `L${lastX.toFixed(2)},${CHART_HEIGHT}`,
    "Z",
  ].join(" ");

  return (
    <div
      data-slot="dashboard-trend-chart"
      className={cn("flex min-w-0 flex-1 flex-col", className)}
    >
      <div className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            {messages.dashboard.trend.totalRevenue}
          </p>
          <p className="truncate text-xl font-semibold tracking-tight tabular-nums">
            {totalRevenue}
          </p>
        </div>
        <p className="text-xs tabular-nums text-muted-foreground">
          {formatNumber(totalTransactions)} {messages.dashboard.trend.transactionUnit}
        </p>
      </div>

      <figure className="m-0 flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="relative min-h-40 flex-1 sm:min-h-52">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex flex-col justify-between"
          >
            <span className="h-px w-full bg-border/70" />
            <span className="h-px w-full bg-border/70" />
            <span className="h-px w-full bg-border/70" />
            <span className="h-px w-full bg-border/70" />
          </div>
          <svg
            viewBox={`0 0 100 ${CHART_HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-labelledby="dashboard-trend-title dashboard-trend-description"
            className="absolute inset-0 h-full w-full text-primary"
          >
            <title id="dashboard-trend-title">{messages.dashboard.trend.chartLabel}</title>
            <desc id="dashboard-trend-description">
              {messages.dashboard.trend.chartDescription(
                totalRevenue,
                formatNumber(totalTransactions),
              )}
            </desc>
            <defs>
              <linearGradient id="dashboard-trend-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={area} fill="url(#dashboard-trend-area)" />
            <polyline
              points={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="mt-2 grid shrink-0 grid-cols-7 gap-0.5" aria-hidden>
          {points.map((point) => (
            <div key={point.date} className="min-w-0 text-center">
              <p className="truncate text-[10px] font-medium text-muted-foreground sm:text-xs">
                {point.label}
              </p>
              <p className="truncate text-[10px] tabular-nums text-foreground/80 sm:text-xs">
                {formatNumber(point.transactionCount)}
              </p>
            </div>
          ))}
        </div>
        <figcaption className="mt-1 text-right text-[10px] text-muted-foreground sm:text-xs">
          {messages.dashboard.trend.countsLegend}
        </figcaption>
      </figure>

      <ul className="sr-only">
        {points.map((point) => (
          <li key={point.date}>
            {messages.dashboard.trend.point(
              point.label,
              formatMoney(point.revenue),
              formatNumber(point.transactionCount),
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
