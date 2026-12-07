import type {
  RevenueData,
  RevenueLineTypeRow,
  RevenueMethodRow,
  RevenueQuery,
} from "@workshop/contracts";
import {
  LINE_TYPES,
  PAYMENT_METHODS,
  emptyLineTypeTotals,
  emptyMethodTotals,
  loadOutletCohort,
  money,
  quantity,
  type LineTypeTotals,
  type MethodTotals,
} from "./cohort";
import { jakartaRangeBounds, reportRange } from "./date-range";
import type { ReportScope } from "./scope";

function methodRows(totals: MethodTotals): RevenueMethodRow[] {
  return PAYMENT_METHODS.map((method) => ({
    method,
    paymentCount: totals[method].count,
    amount: money(totals[method].amountCents),
  }));
}

function lineTypeRows(totals: LineTypeTotals): RevenueLineTypeRow[] {
  return LINE_TYPES.map((lineType) => ({
    lineType,
    lineCount: totals[lineType].lineCount,
    quantity: quantity(totals[lineType].quantity),
    amount: money(totals[lineType].amountCents),
  }));
}

function sumMethods(target: MethodTotals, source: MethodTotals): void {
  for (const method of PAYMENT_METHODS) {
    target[method].count += source[method].count;
    target[method].amountCents += source[method].amountCents;
  }
}

function sumLines(target: LineTypeTotals, source: LineTypeTotals): void {
  for (const lineType of LINE_TYPES) {
    target[lineType].lineCount += source[lineType].lineCount;
    target[lineType].quantity += source[lineType].quantity;
    target[lineType].amountCents += source[lineType].amountCents;
  }
}

export async function getRevenueReport(
  scope: ReportScope,
  query: RevenueQuery,
): Promise<RevenueData> {
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  const rows: RevenueData["rows"] = [];
  const voidRows: NonNullable<RevenueData["void"]>["rows"] = [];
  const totals = { methods: emptyMethodTotals(), lineTypes: emptyLineTypeTotals() };
  const voidTotals = { methods: emptyMethodTotals(), lineTypes: emptyLineTypeTotals() };

  for (const outlet of scope.outlets) {
    const cohort = await loadOutletCohort(outlet.id, start, end);
    rows.push({
      outlet,
      methods: methodRows(cohort.methods),
      lineTypes: lineTypeRows(cohort.lineTypes),
    });
    sumMethods(totals.methods, cohort.methods);
    sumLines(totals.lineTypes, cohort.lineTypes);

    voidRows.push({
      outlet,
      methods: methodRows(cohort.void.methods),
      lineTypes: lineTypeRows(cohort.void.lineTypes),
    });
    sumMethods(voidTotals.methods, cohort.void.methods);
    sumLines(voidTotals.lineTypes, cohort.void.lineTypes);
  }

  return {
    report: "revenue",
    scope,
    range: reportRange(query.from, query.to),
    currency: "IDR",
    rows,
    totals: {
      methods: methodRows(totals.methods),
      lineTypes: lineTypeRows(totals.lineTypes),
      paymentTotal: money(
        PAYMENT_METHODS.reduce((sum, method) => sum + totals.methods[method].amountCents, 0n),
      ),
      lineTotal: money(
        LINE_TYPES.reduce((sum, lineType) => sum + totals.lineTypes[lineType].amountCents, 0n),
      ),
    },
    void: query.includeVoid
      ? {
          rows: voidRows,
          totals: {
            methods: methodRows(voidTotals.methods),
            lineTypes: lineTypeRows(voidTotals.lineTypes),
            paymentTotal: money(
              PAYMENT_METHODS.reduce(
                (sum, method) => sum + voidTotals.methods[method].amountCents,
                0n,
              ),
            ),
            lineTotal: money(
              LINE_TYPES.reduce(
                (sum, lineType) => sum + voidTotals.lineTypes[lineType].amountCents,
                0n,
              ),
            ),
          },
        }
      : null,
  };
}
