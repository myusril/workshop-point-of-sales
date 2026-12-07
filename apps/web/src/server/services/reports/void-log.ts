import { and, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { PaymentMethod, VoidLogData, VoidLogQuery, VoidLogRow } from "@workshop/contracts";
import { formatMoney, parseMoney } from "@workshop/domain";
import { getDb } from "../../db/index";
import { outlets, payments, serviceTransactions, users } from "../../db/schema";
import { cursorDate, cursorString, decodeCursor, encodeCursor } from "../../pagination";
import { PAYMENT_METHODS } from "./cohort";
import { jakartaRangeBounds, reportRange } from "./date-range";
import type { ReportScope } from "./scope";

function voidConditions(scope: ReportScope, query: VoidLogQuery): SQL[] {
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  return [
    inArray(
      serviceTransactions.outletId,
      scope.outlets.map((outlet) => outlet.id),
    ),
    eq(serviceTransactions.status, "void"),
    gte(serviceTransactions.voidedAt, start),
    lte(serviceTransactions.voidedAt, end),
  ];
}

export async function getVoidLogReport(
  scope: ReportScope,
  query: VoidLogQuery,
): Promise<{ data: VoidLogData; nextCursor?: string }> {
  const conditions = voidConditions(scope, query);
  const [totals] = await getDb()
    .select({
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${serviceTransactions.total}), 0)::text`,
    })
    .from(serviceTransactions)
    .where(and(...conditions));

  const [refundTotals] = await getDb()
    .select({
      refunded: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
    })
    .from(payments)
    .innerJoin(serviceTransactions, eq(serviceTransactions.id, payments.transactionId))
    .where(and(...conditions, sql`${payments.voidedAt} is not null`));

  const rowConditions = [...conditions];
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    const rawVoidedAt = cursorString(decoded.keys[0] ?? null);
    cursorDate(rawVoidedAt);
    rowConditions.push(
      sql`(${serviceTransactions.voidedAt}, ${serviceTransactions.id}) < (${rawVoidedAt}::timestamptz, ${decoded.id}::uuid)`,
    );
  }

  const rows = await getDb()
    .select({
      outletId: outlets.id,
      outletCode: outlets.code,
      outletName: outlets.name,
      transactionId: serviceTransactions.id,
      invoiceNumber: serviceTransactions.invoiceNumber,
      transactionDate: serviceTransactions.createdAt,
      voidedAt: serviceTransactions.voidedAt,
      voidedAtCursor: sql<string>`to_char(${serviceTransactions.voidedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      voidedById: users.id,
      voidedByName: users.name,
      reason: serviceTransactions.voidReason,
      total: serviceTransactions.total,
      refundMethod: serviceTransactions.refundMethod,
      refundReference: serviceTransactions.refundReference,
      refundAmount: sql<string | null>`(
        select sum(p.amount)::text
        from payments p
        where p.transaction_id = ${serviceTransactions.id} and p.voided_at is not null
      )`,
    })
    .from(serviceTransactions)
    .innerJoin(outlets, eq(outlets.id, serviceTransactions.outletId))
    .innerJoin(users, eq(users.id, serviceTransactions.voidedBy))
    .where(and(...rowConditions))
    .orderBy(desc(serviceTransactions.voidedAt), desc(serviceTransactions.id))
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page[page.length - 1];
  const reportRows: VoidLogRow[] = page.map((row) => {
    if (!row.voidedAt) throw new Error("Void transaction missing voided_at");
    const refundAmount = row.refundAmount === null ? 0n : parseMoney(row.refundAmount);
    const refund =
      refundAmount > 0n
        ? {
            method: refundMethod(row.refundMethod),
            reference: row.refundReference ?? "",
            amount: formatMoney(refundAmount),
          }
        : null;
    return {
      outlet: { id: row.outletId, code: row.outletCode, name: row.outletName },
      transactionId: row.transactionId,
      invoiceNumber: row.invoiceNumber,
      transactionDate: row.transactionDate.toISOString(),
      voidedAt: row.voidedAt.toISOString(),
      voidedBy: { id: row.voidedById, name: row.voidedByName },
      reason: row.reason ?? "",
      total: row.total,
      refund,
    };
  });

  return {
    data: {
      report: "void-log",
      scope,
      range: reportRange(query.from, query.to),
      rows: reportRows,
      totals: {
        count: totals?.count ?? 0,
        total: formatMoney(parseMoney(totals?.total ?? "0")),
        refunded: formatMoney(parseMoney(refundTotals?.refunded ?? "0")),
      },
    },
    ...(rows.length > query.limit && last
      ? { nextCursor: encodeCursor([last.voidedAtCursor], last.transactionId) }
      : {}),
  };
}

function refundMethod(value: string | null): PaymentMethod {
  if (value !== null && (PAYMENT_METHODS as readonly string[]).includes(value)) {
    return value as PaymentMethod;
  }
  throw new Error("Void refund method missing");
}
