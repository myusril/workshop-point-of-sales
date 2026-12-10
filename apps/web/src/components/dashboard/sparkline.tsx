import type { TrendPoint } from "@/components/dashboard/trend-chart";
import { cn } from "@/lib/utils";

const WIDTH = 100;
const HEIGHT = 30;
const PADDING = 3;

/**
 * Decorative seven-day revenue sparkline for the ink hero. The adjacent text
 * carries the same totals, so the SVG is hidden from assistive technology.
 */
export function RevenueSparkline({
  points,
  className,
}: {
  points: TrendPoint[];
  className?: string;
}) {
  const values = points.map((point) => Math.max(0, Number(point.revenue)));
  const maximum = Math.max(1, ...values);
  const coordinates = values.map((value, index) => ({
    x: points.length > 1 ? (index / (points.length - 1)) * WIDTH : WIDTH / 2,
    y: HEIGHT - PADDING - (value / maximum) * (HEIGHT - PADDING * 2),
  }));
  const line = coordinates
    .map((coordinate) => `${coordinate.x.toFixed(2)},${coordinate.y.toFixed(2)}`)
    .join(" ");
  const last = coordinates.at(-1);
  const area = [
    `M0,${HEIGHT}`,
    ...coordinates.map((coordinate) => `L${coordinate.x.toFixed(2)},${coordinate.y.toFixed(2)}`),
    `L${WIDTH},${HEIGHT}`,
    "Z",
  ].join(" ");

  return (
    <svg
      data-slot="hero-sparkline"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-16 w-full text-panel-foreground", className)}
    >
      <path d={area} fill="currentColor" fillOpacity="0.12" />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.8"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {last ? (
        <circle
          cx={last.x}
          cy={last.y}
          r="2.4"
          fill="currentColor"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  );
}
