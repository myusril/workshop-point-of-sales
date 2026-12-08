import { LoaderCircle } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { formatTaxRate } from "@/lib/display";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export type TotalsPanelValues = {
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  taxRate: string;
  taxInclusive: boolean;
};

export function TotalsPanel({
  values,
  pending,
  className,
}: {
  values: TotalsPanelValues | null;
  pending?: boolean;
  className?: string;
}) {
  return (
    <section aria-labelledby="transaction-totals-heading" aria-live="polite">
      <Card className={cn("gap-0 p-4", className)}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="transaction-totals-heading" className="text-sm font-semibold">
            {messages.transactions.create.totalsTitle}
          </h2>
          {pending ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              {messages.transactions.create.pendingTotals}
            </span>
          ) : null}
        </div>

        {values ? (
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{messages.transactions.create.subtotal}</dt>
              <dd className="tabular-nums">{formatMoney(values.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                {messages.transactions.create.discountTotal}
              </dt>
              <dd className="tabular-nums">{formatMoney(values.discountAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                {messages.transactions.create.taxRate.replace(
                  "{rate}",
                  formatTaxRate(values.taxRate),
                )}
                <span className="block text-xs">
                  {values.taxInclusive
                    ? messages.transactions.create.taxInclusive
                    : messages.transactions.create.taxExclusive}
                </span>
              </dt>
              <dd className="tabular-nums">{formatMoney(values.taxAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t pt-2 text-base font-semibold">
              <dt>{messages.transactions.create.total}</dt>
              <dd className="tabular-nums">{formatMoney(values.total)}</dd>
            </div>
          </dl>
        ) : (
          <div className="mt-3 space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <p className="text-xs text-muted-foreground">
              {messages.transactions.create.previewError}
            </p>
          </div>
        )}
      </Card>
    </section>
  );
}
