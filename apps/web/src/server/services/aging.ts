import { and, asc, eq, gt, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type {
  AgingBucket,
  AgingBucketSummary,
  AgingQuery,
  PayableListItem,
} from "@workshop/contracts";
import { canReadAging, formatMoney, parseMoney, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { purchaseOrders, supplierInvoices, suppliers } from "../db/schema";
import { forbidden, validationFailed } from "../errors";
import { decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet } from "./outlet-scope";

export const AGING_BUCKETS: readonly AgingBucket[] = [
  "current",
  "overdue_1_30",
  "overdue_31_60",
  "overdue_61_90",
  "overdue_90_plus",
];

const DAY_MS = 86_400_000;

export function jakartaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Signed whole calendar-day difference computed on date-only UTC parts. */
export function daysOverdueBetween(asOf: string, dueDate: string): number {
  const asOfParts = asOf.split("-").map(Number);
  const dueParts = dueDate.split("-").map(Number);
  const asOfUtc = Date.UTC(asOfParts[0] ?? 0, (asOfParts[1] ?? 1) - 1, asOfParts[2] ?? 1);
  const dueUtc = Date.UTC(dueParts[0] ?? 0, (dueParts[1] ?? 1) - 1, dueParts[2] ?? 1);
  return Math.round((asOfUtc - dueUtc) / DAY_MS);
}

export function bucketForDaysOverdue(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "overdue_1_30";
  if (daysOverdue <= 60) return "overdue_31_60";
  if (daysOverdue <= 90) return "overdue_61_90";
  return "overdue_90_plus";
}

export type PayableRow = {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseOrderId: string;
  poNumber: string;
  issuedAt: Date;
  dueDate: string;
  total: string;
  paidAmount: string;
  status: string;
};

export function toPayableListItem(row: PayableRow, asOf: string): PayableListItem {
  const daysOverdue = daysOverdueBetween(asOf, row.dueDate);
  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    supplier: { id: row.supplierId, name: row.supplierName },
    purchaseOrder: { id: row.purchaseOrderId, poNumber: row.poNumber },
    issuedAt: row.issuedAt.toISOString(),
    dueDate: row.dueDate,
    total: row.total,
    paidAmount: row.paidAmount,
    outstanding: formatMoney(parseMoney(row.total) - parseMoney(row.paidAmount)),
    status: row.status as PayableListItem["status"],
    daysOverdue,
    bucket: bucketForDaysOverdue(daysOverdue),
  };
}

export const payableColumns = {
  id: supplierInvoices.id,
  invoiceNumber: supplierInvoices.invoiceNumber,
  supplierId: suppliers.id,
  supplierName: suppliers.name,
  purchaseOrderId: purchaseOrders.id,
  poNumber: purchaseOrders.poNumber,
  issuedAt: supplierInvoices.issuedAt,
  dueDate: supplierInvoices.dueDate,
  total: supplierInvoices.total,
  paidAmount: supplierInvoices.paidAmount,
  status: supplierInvoices.status,
};

function bucketCondition(asOf: string, bucket: AgingBucket): SQL {
  const days = sql`(${asOf}::date - ${supplierInvoices.dueDate})`;
  switch (bucket) {
    case "current":
      return sql`${days} <= 0`;
    case "overdue_1_30":
      return sql`${days} between 1 and 30`;
    case "overdue_31_60":
      return sql`${days} between 31 and 60`;
    case "overdue_61_90":
      return sql`${days} between 61 and 90`;
    case "overdue_90_plus":
      return sql`${days} >= 91`;
  }
}

function outstandingConditions(outletId: string, query: AgingQuery): SQL[] {
  const conditions: SQL[] = [
    eq(supplierInvoices.outletId, outletId),
    inArray(supplierInvoices.status, ["unpaid", "partial"]),
    sql`${supplierInvoices.total} > ${supplierInvoices.paidAmount}`,
  ];
  if (query.supplierId) conditions.push(eq(supplierInvoices.supplierId, query.supplierId));
  if (query.q) {
    conditions.push(
      or(
        ilike(supplierInvoices.invoiceNumber, `%${query.q}%`),
        ilike(suppliers.name, `%${query.q}%`),
        ilike(purchaseOrders.poNumber, `%${query.q}%`),
      ) as SQL,
    );
  }
  return conditions;
}

export async function getAgingReport(
  actor: Actor,
  outletId: string,
  query: AgingQuery,
): Promise<{
  data: {
    asOf: string;
    currency: "IDR";
    totalPayables: number;
    totalOutstanding: string;
    buckets: AgingBucketSummary[];
    payables: PayableListItem[];
  };
  nextCursor?: string;
}> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadAging(actor, outletId)) throw forbidden("AGING_READ_FORBIDDEN");

  const db = getDb();
  const asOf = jakartaToday();
  const baseConditions = outstandingConditions(outletId, query);

  const bucketExpression = sql<AgingBucket>`case
    when (${asOf}::date - ${supplierInvoices.dueDate}) <= 0 then 'current'
    when (${asOf}::date - ${supplierInvoices.dueDate}) <= 30 then 'overdue_1_30'
    when (${asOf}::date - ${supplierInvoices.dueDate}) <= 60 then 'overdue_31_60'
    when (${asOf}::date - ${supplierInvoices.dueDate}) <= 90 then 'overdue_61_90'
    else 'overdue_90_plus'
  end`;

  const summaryRows = await db
    .select({
      bucket: bucketExpression,
      payableCount: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${supplierInvoices.total}), 0)::text`,
      outstanding: sql<string>`coalesce(sum(${supplierInvoices.total} - ${supplierInvoices.paidAmount}), 0)::text`,
    })
    .from(supplierInvoices)
    .innerJoin(suppliers, eq(suppliers.id, supplierInvoices.supplierId))
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, supplierInvoices.purchaseOrderId))
    .where(and(...baseConditions))
    .groupBy(sql`1`);

  const summaryByBucket = new Map(summaryRows.map((row) => [row.bucket, row]));
  let totalPayables = 0;
  let totalOutstanding = 0n;
  const buckets = AGING_BUCKETS.map((bucket) => {
    const row = summaryByBucket.get(bucket);
    const count = row?.payableCount ?? 0;
    const outstanding = parseMoney(row?.outstanding ?? "0");
    totalPayables += count;
    totalOutstanding += outstanding;
    return {
      bucket,
      payableCount: count,
      total: formatMoney(parseMoney(row?.total ?? "0")),
      outstanding: formatMoney(outstanding),
    };
  });

  const conditions = [...baseConditions];
  if (query.bucket !== "all") {
    conditions.push(bucketCondition(asOf, query.bucket));
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const dueDate = cursor.keys[0];
    if (dueDate === null || dueDate === undefined) {
      throw validationFailed([{ path: "cursor", message: "Cursor tidak valid" }]);
    }
    conditions.push(
      or(
        gt(supplierInvoices.dueDate, dueDate),
        and(eq(supplierInvoices.dueDate, dueDate), gt(supplierInvoices.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await db
    .select(payableColumns)
    .from(supplierInvoices)
    .innerJoin(suppliers, eq(suppliers.id, supplierInvoices.supplierId))
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, supplierInvoices.purchaseOrderId))
    .where(and(...conditions))
    .orderBy(asc(supplierInvoices.dueDate), asc(supplierInvoices.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];

  return {
    data: {
      asOf,
      currency: "IDR",
      totalPayables,
      totalOutstanding: formatMoney(totalOutstanding),
      buckets,
      payables: page.map((row) => toPayableListItem(row, asOf)),
    },
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.dueDate], last.id) } : {}),
  };
}
