import type {
  AgingBucket,
  MechanicWorkloadSelfRow,
  PaymentMethod,
  RevenueLineTypeRow,
  StockMovementReportRow,
} from "@workshop/contracts";
import { messages } from "@/lib/messages";

const paymentLabels: Record<PaymentMethod, string> = messages.transactions.paymentMethods;
const bucketLabels: Record<AgingBucket, string> = messages.purchasing.bucket;
const movementLabels: Record<StockMovementReportRow["type"], string> =
  messages.reports.stock.movementTypes;
const lineTypeLabels: Record<RevenueLineTypeRow["lineType"], string> =
  messages.reports.revenue.lineTypes;
const selfStatusLabels: Record<MechanicWorkloadSelfRow["status"], string> =
  messages.reports.workload.status;

export function paymentMethodLabel(method: PaymentMethod): string {
  return paymentLabels[method];
}

export function agingBucketLabel(bucket: AgingBucket): string {
  return bucketLabels[bucket];
}

export function movementTypeLabel(type: StockMovementReportRow["type"]): string {
  return movementLabels[type];
}

export function revenueLineTypeLabel(type: RevenueLineTypeRow["lineType"]): string {
  return lineTypeLabels[type];
}

export function workloadStatusLabel(status: MechanicWorkloadSelfRow["status"]): string {
  return selfStatusLabels[status];
}
