import Link from "next/link";
import type { MechanicWorkloadSelfData } from "@workshop/contracts";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { workloadStatusLabel } from "@/components/reports/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function MechanicWorkCard({
  report,
  href,
  className,
}: {
  report: MechanicWorkloadSelfData;
  href: string;
  className?: string;
}) {
  return (
    <Card
      data-slot="dashboard-mechanic-work"
      className={cn(
        "min-w-0 gap-0 border bg-paper py-0 text-paper-foreground shadow-none md:col-span-2 xl:col-span-12",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.mechanicWork.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {messages.dashboard.mechanicToday.description}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="h-10 shrink-0 bg-paper">
          <Link href={href}>{messages.dashboard.mechanicToday.open}</Link>
        </Button>
      </div>

      {report.rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">
          {messages.dashboard.mechanicToday.empty}
        </p>
      ) : (
        <ol className="divide-y divide-border/70">
          {report.rows.map((row, index) => (
            <li
              key={`${row.invoiceNumber}-${row.transactionDate}-${index}`}
              className="grid gap-x-4 gap-y-1.5 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {row.description ?? messages.common.notAvailable}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{row.invoiceNumber}</span>
                  {` · ${formatDateTime(row.transactionDate)}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3 text-sm sm:justify-end">
                <span className="tabular-nums">
                  {messages.dashboard.mechanicWork.quantity.replace(
                    "{quantity}",
                    formatQuantity(row.quantity),
                  )}
                </span>
                <Badge variant={row.status === "void" ? "outline" : "secondary"}>
                  {workloadStatusLabel(row.status)}
                </Badge>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
