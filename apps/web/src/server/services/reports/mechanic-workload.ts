import { and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type {
  MechanicWorkloadAggregateData,
  MechanicWorkloadData,
  MechanicWorkloadQuery,
  MechanicWorkloadSelfData,
  WorkloadAggregateRow,
  WorkloadAggregateTotals,
} from "@workshop/contracts";
import {
  formatMoney,
  formatQuantity,
  membershipFor,
  parseMoney,
  parseQuantity,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../../db/index";
import { mechanics, outlets, serviceTransactionItems, serviceTransactions } from "../../db/schema";
import { ApiError, notFound } from "../../errors";
import { cursorDate, cursorString, decodeCursor, encodeCursor } from "../../pagination";
import { jakartaRangeBounds, reportRange } from "./date-range";
import type { ReportScope } from "./scope";

const NIL_UUID = "00000000-0000-0000-0000-000000000000";

type WorkloadGroupRow = {
  outletId: string;
  outletCode: string;
  outletName: string;
  mechanicId: string | null;
  mechanicName: string | null;
  lineCount: number;
  quantity: string;
  value: string;
};

type WorkloadGroupPage = {
  rows: WorkloadGroupRow[];
  nextCursor?: string;
};

function isSelfView(actor: Actor, scope: ReportScope): boolean {
  if (scope.mode !== "outlet") return false;
  return !actor.isOwner && membershipFor(actor, scope.outlets[0]!.id)?.role === "mechanic";
}

async function resolveSelfMechanic(
  actor: Actor,
  outletId: string,
  mechanicIdFilter: string | undefined,
): Promise<{ id: string; name: string }> {
  const rows = await getDb()
    .select({ id: mechanics.id, name: mechanics.name })
    .from(mechanics)
    .where(
      and(
        eq(mechanics.outletId, outletId),
        eq(mechanics.userId, actor.userId),
        eq(mechanics.isActive, true),
      ),
    );
  if (rows.length === 0) throw notFound("MECHANIC_PROFILE_NOT_FOUND");
  if (rows.length > 1) {
    throw new ApiError(
      409,
      "MECHANIC_PROFILE_AMBIGUOUS",
      "Profil mekanik ganda untuk pengguna ini",
      { count: rows.length },
    );
  }
  const mechanic = rows[0]!;
  if (mechanicIdFilter !== undefined && mechanicIdFilter !== mechanic.id) {
    throw notFound("MECHANIC_NOT_FOUND");
  }
  return mechanic;
}

async function assertMechanicInScope(mechanicId: string, scope: ReportScope): Promise<void> {
  const [row] = await getDb()
    .select({ id: mechanics.id })
    .from(mechanics)
    .where(
      and(
        eq(mechanics.id, mechanicId),
        inArray(
          mechanics.outletId,
          scope.outlets.map((outlet) => outlet.id),
        ),
      ),
    )
    .limit(1);
  if (!row) throw notFound("MECHANIC_NOT_FOUND");
}

function aggregateConditions(
  scope: ReportScope,
  status: "final" | "void",
  query: MechanicWorkloadQuery,
  mechanicIdFilter: string | undefined,
): SQL[] {
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  const conditions: SQL[] = [
    inArray(
      serviceTransactions.outletId,
      scope.outlets.map((outlet) => outlet.id),
    ),
    eq(serviceTransactions.status, status),
    gte(serviceTransactions.createdAt, start),
    lte(serviceTransactions.createdAt, end),
    eq(serviceTransactionItems.lineType, "labour"),
  ];
  if (mechanicIdFilter) conditions.push(eq(serviceTransactionItems.mechanicId, mechanicIdFilter));
  return conditions;
}

async function loadAggregateGroups(
  scope: ReportScope,
  status: "final" | "void",
  query: MechanicWorkloadQuery,
  mechanicIdFilter: string | undefined,
  cursor: string | undefined,
  limit: number | undefined,
): Promise<WorkloadGroupPage> {
  const conditions = aggregateConditions(scope, status, query, mechanicIdFilter);
  if (cursor) {
    const decoded = decodeCursor(cursor);
    const outletCode = cursorString(decoded.keys[0] ?? null);
    const mechanicName = cursorString(decoded.keys[1] ?? null);
    conditions.push(
      sql`(${outlets.code}, coalesce(${mechanics.name}, ''), coalesce(${mechanics.id}, ${NIL_UUID}::uuid)) > (${outletCode}::text, ${mechanicName}::text, ${decoded.id}::uuid)`,
    );
  }

  const base = getDb()
    .select({
      outletId: outlets.id,
      outletCode: outlets.code,
      outletName: outlets.name,
      mechanicId: mechanics.id,
      mechanicName: mechanics.name,
      lineCount: sql<number>`count(*)::int`,
      quantity: sql<string>`coalesce(sum(${serviceTransactionItems.quantity}), 0)::text`,
      value: sql<string>`coalesce(sum(${serviceTransactionItems.lineTotal}), 0)::text`,
    })
    .from(serviceTransactionItems)
    .innerJoin(
      serviceTransactions,
      eq(serviceTransactions.id, serviceTransactionItems.transactionId),
    )
    .innerJoin(outlets, eq(outlets.id, serviceTransactions.outletId))
    .leftJoin(mechanics, eq(mechanics.id, serviceTransactionItems.mechanicId))
    .where(and(...conditions))
    .groupBy(outlets.id, outlets.code, outlets.name, mechanics.id, mechanics.name)
    .orderBy(
      asc(outlets.code),
      asc(sql`coalesce(${mechanics.name}, '')`),
      asc(sql`coalesce(${mechanics.id}, ${NIL_UUID}::uuid)`),
    );

  const rows = limit === undefined ? await base : await base.limit(limit + 1);
  const page = limit === undefined ? rows : rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    rows: page,
    ...(limit !== undefined && rows.length > limit && last
      ? {
          nextCursor: encodeCursor(
            [last.outletCode, last.mechanicName ?? ""],
            last.mechanicId ?? NIL_UUID,
          ),
        }
      : {}),
  };
}

async function loadAggregateTotals(
  scope: ReportScope,
  status: "final" | "void",
  query: MechanicWorkloadQuery,
  mechanicIdFilter: string | undefined,
): Promise<WorkloadAggregateTotals> {
  let lineCount = 0;
  let quantityTotal = 0n;
  let valueTotal = 0n;
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  for (const outlet of scope.outlets) {
    const [row] = await getDb()
      .select({
        lineCount: sql<number>`count(*)::int`,
        quantity: sql<string>`coalesce(sum(${serviceTransactionItems.quantity}), 0)::text`,
        value: sql<string>`coalesce(sum(${serviceTransactionItems.lineTotal}), 0)::text`,
      })
      .from(serviceTransactionItems)
      .innerJoin(
        serviceTransactions,
        eq(serviceTransactions.id, serviceTransactionItems.transactionId),
      )
      .where(
        and(
          eq(serviceTransactions.outletId, outlet.id),
          eq(serviceTransactions.status, status),
          gte(serviceTransactions.createdAt, start),
          lte(serviceTransactions.createdAt, end),
          eq(serviceTransactionItems.lineType, "labour"),
          ...(mechanicIdFilter ? [eq(serviceTransactionItems.mechanicId, mechanicIdFilter)] : []),
        ),
      );
    lineCount += row?.lineCount ?? 0;
    quantityTotal += parseQuantity(row?.quantity ?? "0");
    valueTotal += parseMoney(row?.value ?? "0");
  }
  return {
    labourLineCount: lineCount,
    quantity: formatQuantity(quantityTotal),
    value: formatMoney(valueTotal),
  };
}

function toAggregateRow(row: WorkloadGroupRow): WorkloadAggregateRow {
  return {
    outlet: { id: row.outletId, code: row.outletCode, name: row.outletName },
    mechanic:
      row.mechanicId && row.mechanicName ? { id: row.mechanicId, name: row.mechanicName } : null,
    labourLineCount: row.lineCount,
    quantity: formatQuantity(parseQuantity(row.quantity)),
    value: formatMoney(parseMoney(row.value)),
  };
}

async function getSelfReport(
  actor: Actor,
  scope: ReportScope,
  query: MechanicWorkloadQuery,
): Promise<{ data: MechanicWorkloadSelfData; nextCursor?: string }> {
  if (scope.mode !== "outlet") throw notFound("MECHANIC_NOT_FOUND");
  const outlet = scope.outlets[0]!;
  const mechanic = await resolveSelfMechanic(actor, outlet.id, query.mechanicId);
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  const statuses = query.includeVoid ? ["final", "void"] : ["final"];

  const conditions: SQL[] = [
    eq(serviceTransactions.outletId, outlet.id),
    eq(serviceTransactionItems.mechanicId, mechanic.id),
    eq(serviceTransactionItems.lineType, "labour"),
    gte(serviceTransactions.createdAt, start),
    lte(serviceTransactions.createdAt, end),
    inArray(serviceTransactions.status, statuses),
  ];
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    const rawCreatedAt = cursorString(decoded.keys[0] ?? null);
    cursorDate(rawCreatedAt);
    conditions.push(
      sql`(${serviceTransactions.createdAt}, ${serviceTransactionItems.id}) < (${rawCreatedAt}::timestamptz, ${decoded.id}::uuid)`,
    );
  }

  const rows = await getDb()
    .select({
      id: serviceTransactionItems.id,
      invoiceNumber: serviceTransactions.invoiceNumber,
      transactionDate: serviceTransactions.createdAt,
      transactionDateCursor: sql<string>`to_char(${serviceTransactions.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      description: serviceTransactionItems.description,
      quantity: serviceTransactionItems.quantity,
      status: serviceTransactions.status,
    })
    .from(serviceTransactionItems)
    .innerJoin(
      serviceTransactions,
      eq(serviceTransactions.id, serviceTransactionItems.transactionId),
    )
    .where(and(...conditions))
    .orderBy(desc(serviceTransactions.createdAt), desc(serviceTransactionItems.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page[page.length - 1];

  const [summary] = await getDb()
    .select({
      lineCount: sql<number>`count(*)::int`,
      quantity: sql<string>`coalesce(sum(${serviceTransactionItems.quantity}), 0)::text`,
    })
    .from(serviceTransactionItems)
    .innerJoin(
      serviceTransactions,
      eq(serviceTransactions.id, serviceTransactionItems.transactionId),
    )
    .where(
      and(
        eq(serviceTransactions.outletId, outlet.id),
        eq(serviceTransactionItems.mechanicId, mechanic.id),
        eq(serviceTransactionItems.lineType, "labour"),
        gte(serviceTransactions.createdAt, start),
        lte(serviceTransactions.createdAt, end),
        inArray(serviceTransactions.status, statuses),
      ),
    );

  return {
    data: {
      report: "mechanic-workload",
      mode: "self",
      scope: { mode: "outlet", outlets: [outlet] },
      range: reportRange(query.from, query.to),
      mechanic,
      rows: page.map((row) => ({
        invoiceNumber: row.invoiceNumber,
        transactionDate: row.transactionDate.toISOString(),
        description: row.description,
        quantity: formatQuantity(parseQuantity(row.quantity)),
        status: row.status as "final" | "void",
      })),
      summary: {
        lineCount: summary?.lineCount ?? 0,
        quantity: formatQuantity(parseQuantity(summary?.quantity ?? "0")),
      },
    },
    ...(rows.length > query.limit && last
      ? { nextCursor: encodeCursor([last.transactionDateCursor], last.id) }
      : {}),
  };
}

async function getAggregateReport(
  scope: ReportScope,
  query: MechanicWorkloadQuery,
): Promise<{ data: MechanicWorkloadAggregateData; nextCursor?: string }> {
  if (query.mechanicId) await assertMechanicInScope(query.mechanicId, scope);
  const page = await loadAggregateGroups(
    scope,
    "final",
    query,
    query.mechanicId,
    query.cursor,
    query.limit,
  );
  const totals = await loadAggregateTotals(scope, "final", query, query.mechanicId);
  const voidBlock = query.includeVoid
    ? {
        rows: (
          await loadAggregateGroups(scope, "void", query, query.mechanicId, undefined, undefined)
        ).rows.map(toAggregateRow),
        totals: await loadAggregateTotals(scope, "void", query, query.mechanicId),
      }
    : null;

  return {
    data: {
      report: "mechanic-workload",
      mode: "aggregate",
      scope,
      range: reportRange(query.from, query.to),
      rows: page.rows.map(toAggregateRow),
      totals,
      void: voidBlock,
    },
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
  };
}

export async function getMechanicWorkloadReport(
  actor: Actor,
  scope: ReportScope,
  query: MechanicWorkloadQuery,
): Promise<{ data: MechanicWorkloadData; nextCursor?: string }> {
  if (isSelfView(actor, scope)) return getSelfReport(actor, scope, query);
  return getAggregateReport(scope, query);
}
