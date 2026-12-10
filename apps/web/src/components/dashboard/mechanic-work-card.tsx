import Link from "next/link";
import { Wrench } from "lucide-react";
import type { MechanicWorkloadSelfData } from "@workshop/contracts";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { workloadStatusLabel } from "@/components/reports/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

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
    <Card data-slot="dashboard-mechanic-work" className={`h-full min-w-0 gap-0 ${className ?? ""}`}>
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Wrench className="size-4 text-muted-foreground" aria-hidden />
              {messages.dashboard.mechanicWork.title}
            </CardTitle>
            <CardDescription>{messages.dashboard.mechanicWork.description}</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href={href}>{messages.dashboard.mechanicWork.open}</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {report.rows.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
            {messages.dashboard.mechanicWork.empty}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {report.rows.map((row, index) => (
              <li
                key={`${row.invoiceNumber}-${row.transactionDate}-${index}`}
                className="flex flex-col gap-1.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium tabular-nums">{row.invoiceNumber}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.description ?? messages.common.notAvailable} ·{" "}
                    {formatDateTime(row.transactionDate)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-sm">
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
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
