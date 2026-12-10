import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";
import type { TransactionListItem } from "@workshop/contracts";
import { formatDate, formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import {
  PaymentStatusBadge,
  TransactionStatusBadge,
} from "@/components/transactions/transaction-status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReportError } from "@/components/reports/report-controls";

export function ActivityCard({
  transactions,
  href,
  errorCode,
  className,
}: {
  transactions: TransactionListItem[];
  href: string;
  errorCode?: string | null;
  className?: string;
}) {
  return (
    <Card
      data-slot="dashboard-activity"
      className={cn(
        "min-w-0 gap-0 border bg-paper py-0 text-paper-foreground shadow-none md:col-span-2 xl:col-span-8",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.activity.title}
          </h2>
          <p className="text-xs text-muted-foreground">{messages.dashboard.activity.description}</p>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href={href}>{messages.dashboard.activity.open}</Link>
        </Button>
      </div>

      {errorCode ? (
        <div className="px-5 py-4">
          <ReportError code={errorCode} retryHref="/dashboard" />
        </div>
      ) : transactions.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <span
            className="grid size-10 place-items-center rounded-full border bg-background text-muted-foreground"
            aria-hidden
          >
            <ReceiptText className="size-4" />
          </span>
          <p className="mt-3 text-sm font-semibold">{messages.dashboard.emptyTitle}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {messages.dashboard.emptyDescription}
          </p>
          <Button asChild className="mt-4 h-11">
            <Link href="/pos">
              <Plus className="size-4" aria-hidden />
              {messages.dashboard.quickTransactions}
            </Link>
          </Button>
        </div>
      ) : (
        <ol className="flex-1 divide-y divide-border/70">
          {transactions.map((transaction) => (
            <li key={transaction.id}>
              <Link
                href={`/transactions/${transaction.id}`}
                className="grid gap-x-4 gap-y-2 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-sm font-semibold tracking-tight">
                      {transaction.vehicle.plateNumber}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">
                      {transaction.customer.name}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    <span className="font-mono">{transaction.invoiceNumber}</span>
                    {` · ${formatDate(transaction.createdAt)}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatMoney(transaction.total)}
                  </span>
                  <TransactionStatusBadge status={transaction.status} />
                  <PaymentStatusBadge
                    status={transaction.paymentStatus}
                    voided={transaction.status === "void"}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
