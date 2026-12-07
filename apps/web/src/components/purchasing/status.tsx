import type { AgingBucket, PayableListItem } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

type PayableStatus = PayableListItem["status"];

const orderLabels: Record<string, string> = messages.purchasing.status;
const payableLabels: Record<string, string> = messages.purchasing.payableStatus;
const bucketLabels: Record<string, string> = messages.purchasing.bucket;

export function PurchaseOrderStatusBadge({ status }: { status: string }) {
  const label = orderLabels[status] ?? status;
  return (
    <Badge
      variant={status === "received" ? "secondary" : "outline"}
      className={cn(
        status === "partially_received" && "border-amber-500/50 text-amber-700 dark:text-amber-400",
        status === "ordered" && "border-sky-500/50 text-sky-700 dark:text-sky-400",
        status === "received" && "border-success/40 text-success",
      )}
    >
      {label}
    </Badge>
  );
}

export function PayableStatusBadge({ status }: { status: PayableStatus }) {
  return (
    <Badge
      variant={status === "paid" ? "secondary" : "outline"}
      className={cn(
        status === "unpaid" && "border-destructive/40 text-destructive-text",
        status === "partial" && "border-amber-500/50 text-amber-700 dark:text-amber-400",
        status === "paid" && "border-success/40 text-success",
        status === "void" && "text-muted-foreground line-through",
      )}
    >
      {payableLabels[status] ?? status}
    </Badge>
  );
}

export function AgingBucketBadge({ bucket }: { bucket: AgingBucket }) {
  return (
    <Badge variant={bucket === "current" ? "secondary" : "outline"}>
      {bucketLabels[bucket] ?? bucket}
    </Badge>
  );
}

export function daysOverdueLabel(days: number): string {
  if (days < 0) return messages.purchasing.common.notDue;
  if (days === 0) return messages.purchasing.common.dueToday;
  return messages.purchasing.common.daysOverdue.replace("{days}", String(days));
}

export function bucketLabel(bucket: AgingBucket | "all"): string {
  return bucketLabels[bucket] ?? bucket;
}
