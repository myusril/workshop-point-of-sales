import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  href?: string;
  selected?: boolean;
  className?: string;
};

function StatCardBody({
  label,
  value,
  hint,
  icon: Icon,
}: Pick<StatCardProps, "label" | "value" | "hint" | "icon">) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p
          className="min-w-0 truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          title={label}
        >
          {label}
        </p>
        {Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
      </div>
      <p className="mt-2 truncate text-2xl font-semibold tracking-tight tabular-nums" title={value}>
        {value}
      </p>
      {hint ? (
        <p className="mt-1 truncate text-xs text-muted-foreground" title={hint}>
          {hint}
        </p>
      ) : null}
    </>
  );
}

/**
 * One metric tile for every index/report summary. Pass `href` for a filter tile
 * (aging buckets); `selected` keeps the active filter visibly and semantically marked.
 */
export function StatCard({
  label,
  value,
  hint,
  icon,
  href,
  selected = false,
  className,
}: StatCardProps) {
  const body = (
    <Card
      data-slot="stat-card"
      data-selected={selected ? "true" : undefined}
      className={cn(
        "h-full min-w-0 gap-0 p-4 transition-colors",
        selected
          ? "border-accent-foreground/50 ring-1 ring-accent-foreground/30"
          : href
            ? "group-hover:bg-muted/30"
            : null,
        className,
      )}
    >
      <StatCardBody label={label} value={value} hint={hint} icon={icon} />
    </Card>
  );

  if (!href) return body;

  return (
    <Link
      href={href}
      aria-current={selected ? "page" : undefined}
      data-slot="stat-card-link"
      className={cn(
        "group block h-full min-w-0 rounded-xl",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
      )}
    >
      {body}
    </Link>
  );
}

/**
 * Responsive metric grid: one column on narrow screens, then as many
 * 180px-minimum tracks as the container allows. Cards stretch to equal height.
 */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-slot="stat-grid"
      className={cn(
        "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-stretch gap-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
