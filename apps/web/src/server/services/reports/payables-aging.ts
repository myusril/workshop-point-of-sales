import type {
  AgingBucketSummary,
  PayableListItem,
  PayablesAgingReportQuery,
  PayablesAgingReportResponse,
  ReportOutletRef,
} from "@workshop/contracts";
import { formatMoney, parseMoney, type Actor } from "@workshop/domain";
import { ApiError } from "../../errors";
import { AGING_BUCKETS, getAgingReport, jakartaToday } from "../aging";
import type { ReportScope } from "./scope";

export type AgingPayableRow = { outlet: ReportOutletRef; payable: PayableListItem };

function emptyBucketTotals(): AgingBucketSummary[] {
  return AGING_BUCKETS.map((bucket) => ({
    bucket,
    payableCount: 0,
    total: "0.00",
    outstanding: "0.00",
  }));
}

function addBucketSummaries(target: AgingBucketSummary[], source: AgingBucketSummary[]): void {
  for (const summary of source) {
    const row = target.find((item) => item.bucket === summary.bucket);
    if (!row) continue;
    row.payableCount += summary.payableCount;
    row.total = formatMoney(parseMoney(row.total) + parseMoney(summary.total));
    row.outstanding = formatMoney(parseMoney(row.outstanding) + parseMoney(summary.outstanding));
  }
}

export async function getPayablesAgingReport(
  actor: Actor,
  scope: ReportScope,
  query: PayablesAgingReportQuery,
): Promise<PayablesAgingReportResponse> {
  if (scope.mode === "outlet") {
    const outlet = scope.outlets[0]!;
    const report = await getAgingReport(actor, outlet.id, {
      cursor: query.cursor,
      limit: query.limit,
      bucket: query.bucket,
      supplierId: query.supplierId,
    });
    return {
      data: {
        report: "payables-aging",
        scope,
        asOf: report.data.asOf,
        currency: "IDR",
        totalPayables: report.data.totalPayables,
        totalOutstanding: report.data.totalOutstanding,
        buckets: report.data.buckets,
        payables: report.data.payables,
      },
      ...(report.nextCursor ? { nextCursor: report.nextCursor } : {}),
    };
  }

  const outlets = [];
  const totals = {
    totalPayables: 0,
    totalOutstanding: 0n,
    buckets: emptyBucketTotals(),
  };
  let asOf = jakartaToday();
  for (const outlet of scope.outlets) {
    const report = await getAgingReport(actor, outlet.id, {
      limit: 100,
      bucket: query.bucket,
      supplierId: query.supplierId,
    });
    asOf = report.data.asOf;
    outlets.push({
      outlet,
      totalPayables: report.data.totalPayables,
      totalOutstanding: report.data.totalOutstanding,
      buckets: report.data.buckets,
    });
    totals.totalPayables += report.data.totalPayables;
    totals.totalOutstanding += parseMoney(report.data.totalOutstanding);
    addBucketSummaries(totals.buckets, report.data.buckets);
  }

  return {
    data: {
      report: "payables-aging",
      scope,
      asOf,
      currency: "IDR",
      outlets,
      totals: {
        totalPayables: totals.totalPayables,
        totalOutstanding: formatMoney(totals.totalOutstanding),
        buckets: totals.buckets,
      },
    },
  };
}

/** Fast cap source when no bucket filter narrows the payable rows. */
export async function countAgingPayables(
  actor: Actor,
  scope: ReportScope,
  query: PayablesAgingReportQuery,
): Promise<number | null> {
  if (query.bucket !== "all") return null;
  let total = 0;
  for (const outlet of scope.outlets) {
    const report = await getAgingReport(actor, outlet.id, {
      limit: 1,
      bucket: "all",
      supplierId: query.supplierId,
    });
    total += report.data.totalPayables;
  }
  return total;
}

/** Collects every payable row for the export, stopping hard above the row cap. */
export async function collectAgingPayables(
  actor: Actor,
  scope: ReportScope,
  query: PayablesAgingReportQuery,
  rowLimit: number,
): Promise<AgingPayableRow[]> {
  const rows: AgingPayableRow[] = [];
  for (const outlet of scope.outlets) {
    let cursor: string | undefined;
    do {
      const report = await getAgingReport(actor, outlet.id, {
        cursor,
        limit: 100,
        bucket: query.bucket,
        supplierId: query.supplierId,
      });
      for (const payable of report.data.payables) rows.push({ outlet, payable });
      if (rows.length > rowLimit) {
        throw new ApiError(422, "REPORT_EXPORT_TOO_LARGE", "Ekspor melebihi batas baris", {
          limit: rowLimit,
          rowCount: rows.length,
        });
      }
      cursor = report.nextCursor;
    } while (cursor);
  }
  return rows;
}
