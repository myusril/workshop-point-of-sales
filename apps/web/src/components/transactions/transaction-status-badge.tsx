import type { PaymentStatus, TransactionStatus } from "@workshop/contracts";
import { Badge } from "@/components/ui/badge";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";

export function TransactionStatusBadge({
  status,
  className,
}: {
  status: TransactionStatus;
  className?: string;
}) {
  if (status === "void") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "border-destructive/40 bg-destructive/10 font-semibold text-destructive-text",
          className,
        )}
      >
        {messages.transactions.status.void}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className={className}>
      {messages.transactions.status.final}
    </Badge>
  );
}

export function PaymentStatusBadge({
  status,
  voided,
  className,
}: {
  status: PaymentStatus;
  voided?: boolean;
  className?: string;
}) {
  if (voided) {
    return (
      <Badge variant="outline" className={cn("text-muted-foreground", className)}>
        {messages.transactions.list.noBalance}
      </Badge>
    );
  }
  if (status === "paid") {
    return (
      <Badge
        variant="outline"
        className={cn("border-success/40 bg-success/10 text-success", className)}
      >
        {messages.transactions.paymentStatus.paid}
      </Badge>
    );
  }
  if (status === "partial") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
          className,
        )}
      >
        {messages.transactions.paymentStatus.partial}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("text-muted-foreground", className)}>
      {messages.transactions.paymentStatus.unpaid}
    </Badge>
  );
}
