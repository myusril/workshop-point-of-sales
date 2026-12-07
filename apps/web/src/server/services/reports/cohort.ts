import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { PaymentMethod } from "@workshop/contracts";
import {
  formatMoney,
  formatQuantity,
  parseMoney,
  parseQuantity,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../../db/index";
import { payments, serviceTransactionItems, serviceTransactions } from "../../db/schema";

export const PAYMENT_METHODS = ["cash", "transfer", "qris", "debit", "credit"] as const;
export const LINE_TYPES = ["labour", "part"] as const;

export type MethodTotals = Record<PaymentMethod, { count: number; amountCents: bigint }>;
export type LineTypeTotals = Record<
  (typeof LINE_TYPES)[number],
  { lineCount: number; quantity: bigint; amountCents: bigint }
>;

export type OutletCohort = {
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
  methods: MethodTotals;
  lineTypes: LineTypeTotals;
  void: {
    count: number;
    totalCents: bigint;
    refundedCents: bigint;
    methods: MethodTotals;
    lineTypes: LineTypeTotals;
  };
};

export function emptyMethodTotals(): MethodTotals {
  return Object.fromEntries(
    PAYMENT_METHODS.map((method) => [method, { count: 0, amountCents: 0n }]),
  ) as MethodTotals;
}

export function emptyLineTypeTotals(): LineTypeTotals {
  return {
    labour: { lineCount: 0, quantity: 0n, amountCents: 0n },
    part: { lineCount: 0, quantity: 0n, amountCents: 0n },
  };
}

export function addMoney(...values: bigint[]): bigint {
  return values.reduce((sum, value) => sum + value, 0n);
}

/** Payments are attributed to the transaction's created_at cohort, never paid_at. */
export async function loadOutletCohort(
  outletId: string,
  fromInstant: Date,
  toInstant: Date,
): Promise<OutletCohort> {
  const db = getDb();
  const finalInRange = and(
    eq(serviceTransactions.outletId, outletId),
    eq(serviceTransactions.status, "final"),
    gte(serviceTransactions.createdAt, fromInstant),
    lte(serviceTransactions.createdAt, toInstant),
  );
  const voidInRange = and(
    eq(serviceTransactions.outletId, outletId),
    eq(serviceTransactions.status, "void"),
    gte(serviceTransactions.createdAt, fromInstant),
    lte(serviceTransactions.createdAt, toInstant),
  );

  const [transactionTotals] = await db
    .select({
      transactionCount: sql<number>`count(*)::int`,
      subtotal: sql<string>`coalesce(sum(${serviceTransactions.subtotal}), 0)::text`,
      discount: sql<string>`coalesce(sum(${serviceTransactions.discountAmount}), 0)::text`,
      tax: sql<string>`coalesce(sum(${serviceTransactions.taxAmount}), 0)::text`,
      total: sql<string>`coalesce(sum(${serviceTransactions.total}), 0)::text`,
    })
    .from(serviceTransactions)
    .where(finalInRange);

  const lineRows = await db
    .select({
      lineType: serviceTransactionItems.lineType,
      lineCount: sql<number>`count(*)::int`,
      quantity: sql<string>`coalesce(sum(${serviceTransactionItems.quantity}), 0)::text`,
      amount: sql<string>`coalesce(sum(${serviceTransactionItems.lineTotal}), 0)::text`,
    })
    .from(serviceTransactionItems)
    .innerJoin(
      serviceTransactions,
      eq(serviceTransactions.id, serviceTransactionItems.transactionId),
    )
    .where(finalInRange)
    .groupBy(serviceTransactionItems.lineType);

  const paymentRows = await db
    .select({
      method: payments.method,
      count: sql<number>`count(*)::int`,
      amount: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
    })
    .from(payments)
    .innerJoin(serviceTransactions, eq(serviceTransactions.id, payments.transactionId))
    .where(and(finalInRange, isNull(payments.voidedAt)))
    .groupBy(payments.method);

  const [voidTotals] = await db
    .select({
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${serviceTransactions.total}), 0)::text`,
    })
    .from(serviceTransactions)
    .where(voidInRange);

  const voidPaymentRows = await db
    .select({
      method: payments.method,
      count: sql<number>`count(*)::int`,
      amount: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
    })
    .from(payments)
    .innerJoin(serviceTransactions, eq(serviceTransactions.id, payments.transactionId))
    .where(and(voidInRange, sql`${payments.voidedAt} is not null`))
    .groupBy(payments.method);

  const voidLineRows = await db
    .select({
      lineType: serviceTransactionItems.lineType,
      lineCount: sql<number>`count(*)::int`,
      quantity: sql<string>`coalesce(sum(${serviceTransactionItems.quantity}), 0)::text`,
      amount: sql<string>`coalesce(sum(${serviceTransactionItems.lineTotal}), 0)::text`,
    })
    .from(serviceTransactionItems)
    .innerJoin(
      serviceTransactions,
      eq(serviceTransactions.id, serviceTransactionItems.transactionId),
    )
    .where(voidInRange)
    .groupBy(serviceTransactionItems.lineType);

  const methods = emptyMethodTotals();
  for (const row of paymentRows) {
    if (!(row.method in methods)) continue;
    const method = row.method as PaymentMethod;
    methods[method] = { count: row.count, amountCents: parseMoney(row.amount) };
  }
  const lineTypes = emptyLineTypeTotals();
  for (const row of lineRows) {
    if (row.lineType !== "labour" && row.lineType !== "part") continue;
    lineTypes[row.lineType] = {
      lineCount: row.lineCount,
      quantity: parseQuantity(row.quantity),
      amountCents: parseMoney(row.amount),
    };
  }
  const voidMethods = emptyMethodTotals();
  for (const row of voidPaymentRows) {
    if (!(row.method in voidMethods)) continue;
    const method = row.method as PaymentMethod;
    voidMethods[method] = { count: row.count, amountCents: parseMoney(row.amount) };
  }
  const voidLineTypes = emptyLineTypeTotals();
  for (const row of voidLineRows) {
    if (row.lineType !== "labour" && row.lineType !== "part") continue;
    voidLineTypes[row.lineType] = {
      lineCount: row.lineCount,
      quantity: parseQuantity(row.quantity),
      amountCents: parseMoney(row.amount),
    };
  }

  const totalCents = parseMoney(transactionTotals?.total ?? "0");
  const paidCents = addMoney(...PAYMENT_METHODS.map((method) => methods[method].amountCents));
  // Σ(T.total − ΣP) is exactly ΣT.total − ΣP for the same cohort.
  const outstandingCents = totalCents - paidCents;
  const billedCents = paidCents + outstandingCents;
  const varianceCents = totalCents - billedCents;
  const refundedCents = addMoney(
    ...PAYMENT_METHODS.map((method) => voidMethods[method].amountCents),
  );

  return {
    transactionCount: transactionTotals?.transactionCount ?? 0,
    labourCents: lineTypes.labour.amountCents,
    partsCents: lineTypes.part.amountCents,
    subtotalCents: parseMoney(transactionTotals?.subtotal ?? "0"),
    discountCents: parseMoney(transactionTotals?.discount ?? "0"),
    taxCents: parseMoney(transactionTotals?.tax ?? "0"),
    totalCents,
    paidCents,
    outstandingCents,
    billedCents,
    varianceCents,
    refundedCents,
    methods,
    lineTypes,
    void: {
      count: voidTotals?.count ?? 0,
      totalCents: parseMoney(voidTotals?.total ?? "0"),
      refundedCents,
      methods: voidMethods,
      lineTypes: voidLineTypes,
    },
  };
}

export function money(value: bigint): string {
  return formatMoney(value);
}

export function quantity(value: bigint): string {
  return formatQuantity(value);
}

/** The report core never needs the actor for cohort maths; kept for call-site symmetry. */
export type CohortActor = Actor;
