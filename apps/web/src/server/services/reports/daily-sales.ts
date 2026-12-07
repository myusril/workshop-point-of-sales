import type { DailyMetrics, DailySalesData, DailySalesQuery } from "@workshop/contracts";
import { ApiError } from "../../errors";
import { getLogger } from "../../logger";
import { loadOutletCohort, money } from "./cohort";
import { jakartaRangeBounds, reportRange } from "./date-range";
import type { ReportScope } from "./scope";

type DailyTotals = {
  transactionCount: number;
  labourCents: bigint;
  partsCents: bigint;
  subtotalCents: bigint;
  discountCents: bigint;
  taxCents: bigint;
  totalCents: bigint;
  paidCents: bigint;
  outstandingCents: bigint;
  billedCents: bigint;
  varianceCents: bigint;
  refundedCents: bigint;
  voidCount: number;
  voidTotalCents: bigint;
  voidRefundedCents: bigint;
};

function emptyTotals(): DailyTotals {
  return {
    transactionCount: 0,
    labourCents: 0n,
    partsCents: 0n,
    subtotalCents: 0n,
    discountCents: 0n,
    taxCents: 0n,
    totalCents: 0n,
    paidCents: 0n,
    outstandingCents: 0n,
    billedCents: 0n,
    varianceCents: 0n,
    refundedCents: 0n,
    voidCount: 0,
    voidTotalCents: 0n,
    voidRefundedCents: 0n,
  };
}

function metricsFromTotals(totals: DailyTotals): DailyMetrics {
  return {
    transactionCount: totals.transactionCount,
    labourTotal: money(totals.labourCents),
    partsTotal: money(totals.partsCents),
    subtotal: money(totals.subtotalCents),
    discount: money(totals.discountCents),
    tax: money(totals.taxCents),
    total: money(totals.totalCents),
    paid: money(totals.paidCents),
    outstanding: money(totals.outstandingCents),
    billed: money(totals.billedCents),
    variance: money(totals.varianceCents),
    refunds: money(totals.refundedCents),
  };
}

export async function getDailySalesReport(
  scope: ReportScope,
  query: DailySalesQuery,
): Promise<DailySalesData> {
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  const totals = emptyTotals();
  const rows: DailySalesData["rows"] = [];
  const voidRows: NonNullable<DailySalesData["void"]["rows"]> = [];

  for (const outlet of scope.outlets) {
    const cohort = await loadOutletCohort(outlet.id, start, end);
    rows.push({
      outlet,
      transactionCount: cohort.transactionCount,
      labourTotal: money(cohort.labourCents),
      partsTotal: money(cohort.partsCents),
      subtotal: money(cohort.subtotalCents),
      discount: money(cohort.discountCents),
      tax: money(cohort.taxCents),
      total: money(cohort.totalCents),
      paid: money(cohort.paidCents),
      outstanding: money(cohort.outstandingCents),
      billed: money(cohort.billedCents),
      variance: money(cohort.varianceCents),
      refunds: money(cohort.refundedCents),
    });

    totals.transactionCount += cohort.transactionCount;
    totals.labourCents += cohort.labourCents;
    totals.partsCents += cohort.partsCents;
    totals.subtotalCents += cohort.subtotalCents;
    totals.discountCents += cohort.discountCents;
    totals.taxCents += cohort.taxCents;
    totals.totalCents += cohort.totalCents;
    totals.paidCents += cohort.paidCents;
    totals.outstandingCents += cohort.outstandingCents;
    totals.billedCents += cohort.billedCents;
    totals.varianceCents += cohort.varianceCents;
    totals.refundedCents += cohort.refundedCents;
    totals.voidCount += cohort.void.count;
    totals.voidTotalCents += cohort.void.totalCents;
    totals.voidRefundedCents += cohort.void.refundedCents;

    voidRows.push({
      outlet,
      count: cohort.void.count,
      total: money(cohort.void.totalCents),
      refunded: money(cohort.void.refundedCents),
    });

    if (cohort.varianceCents !== 0n) {
      getLogger().error(
        {
          report: "daily-sales",
          scope: scope.mode,
          outletCount: scope.outlets.length,
          rowCount: cohort.transactionCount,
        },
        "report reconciliation failed",
      );
      throw new ApiError(500, "REPORT_RECONCILIATION_FAILED", "Rekonsiliasi laporan gagal");
    }
  }

  return {
    report: "daily-sales",
    scope,
    range: reportRange(query.from, query.to),
    currency: "IDR",
    rows,
    totals: metricsFromTotals(totals),
    void: {
      count: totals.voidCount,
      total: money(totals.voidTotalCents),
      refunded: money(totals.voidRefundedCents),
      rows: query.includeVoid ? voidRows : null,
    },
  };
}
