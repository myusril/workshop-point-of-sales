import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";
import type { TransactionListItem } from "@workshop/contracts";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import {
  PaymentStatusBadge,
  TransactionStatusBadge,
} from "@/components/transactions/transaction-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function RecentTransactionsCard({
  transactions,
  href,
  className,
}: {
  transactions: TransactionListItem[];
  href: string;
  className?: string;
}) {
  return (
    <Card
      data-slot="dashboard-recent-transactions"
      className={`h-full min-w-0 gap-0 ${className ?? ""}`}
    >
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle>{messages.dashboard.activityTitle}</CardTitle>
            <CardDescription>{messages.dashboard.activityDescription}</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href={href}>{messages.dashboard.viewAllTransactions}</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-4">
        {transactions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/30 px-6 py-8 text-center">
            <span
              className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"
              aria-hidden
            >
              <ReceiptText className="size-4" />
            </span>
            <p className="mt-3 text-sm font-semibold">{messages.dashboard.emptyTitle}</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {messages.dashboard.emptyDescription}
            </p>
            <Button asChild className="mt-4">
              <Link href="/pos">
                <Plus className="size-4" aria-hidden />
                {messages.dashboard.quickTransactions}
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="divide-y rounded-lg border">
              {transactions.map((transaction) => (
                <li key={transaction.id}>
                  <Link
                    href={`/transactions/${transaction.id}`}
                    className="flex flex-col gap-2 px-3 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{transaction.invoiceNumber}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {transaction.customer.name} ·{" "}
                        <span className="tabular-nums">{transaction.vehicle.plateNumber}</span>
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
            </ul>
            <p className="mt-auto pt-3 text-xs text-muted-foreground">
              {messages.dashboard.activityCount.replace(
                "{count}",
                formatNumber(transactions.length),
              )}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
