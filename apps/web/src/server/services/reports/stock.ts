import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import type {
  ReportOutletRef,
  StockMovementReportRow,
  StockOnHandOutletRow,
  StockQuery,
  StockReportData,
  StockReportSummary,
  StockRow,
} from "@workshop/contracts";
import type { Actor } from "@workshop/domain";
import { getDb } from "../../db/index";
import { inventoryStock, parts, stockMovements } from "../../db/schema";
import { ApiError } from "../../errors";
import { cursorDate, cursorString, decodeCursor, encodeCursor } from "../../pagination";
import { listStockPage } from "../stock";
import { jakartaRangeBounds, reportRange } from "./date-range";
import type { ReportScope } from "./scope";

type OutletSummary = {
  outlet: ReportOutletRef;
  partCount: number;
  lowStockCount: number;
};

async function stockSummary(outletId: string, lowStock: boolean): Promise<StockReportSummary> {
  const [row] = await getDb()
    .select({
      partCount: sql<number>`count(*)::int`,
      lowStockCount: sql<number>`(count(*) filter (where ${inventoryStock.id} is not null and ${inventoryStock.quantityOnHand} < ${inventoryStock.minimumQuantity}))::int`,
    })
    .from(parts)
    .leftJoin(
      inventoryStock,
      and(eq(inventoryStock.partId, parts.id), eq(inventoryStock.outletId, outletId)),
    )
    .where(eq(parts.isActive, true));
  const lowStockCount = row?.lowStockCount ?? 0;
  return {
    partCount: lowStock ? lowStockCount : (row?.partCount ?? 0),
    lowStockCount,
  };
}

function toOnHandRow(outlet: ReportOutletRef, row: StockRow): StockOnHandOutletRow {
  return {
    outlet,
    part: {
      id: row.part.id,
      sku: row.part.sku,
      name: row.part.name,
      unit: row.part.unit,
    },
    quantityOnHand: row.quantityOnHand,
    minimumQuantity: row.minimumQuantity,
    lowStock: row.lowStock,
  };
}

async function getOnHandReport(
  actor: Actor,
  scope: ReportScope,
  query: StockQuery,
): Promise<{ data: StockReportData; nextCursor?: string }> {
  if (scope.mode === "consolidated") {
    const summaries: OutletSummary[] = [];
    const totals = { partCount: 0, lowStockCount: 0 };
    for (const outlet of scope.outlets) {
      const summary = await stockSummary(outlet.id, query.lowStock);
      summaries.push({ outlet, ...summary });
      totals.partCount += summary.partCount;
      totals.lowStockCount += summary.lowStockCount;
    }
    return {
      data: {
        mode: "consolidated",
        report: "stock",
        view: "on-hand",
        scope,
        range: reportRange(query.from, query.to),
        outlets: summaries,
        totals,
      },
    };
  }

  const outlet = scope.outlets[0]!;
  const summary = await stockSummary(outlet.id, query.lowStock);
  const page = await listStockPage(actor, outlet.id, {
    cursor: query.cursor,
    limit: query.limit,
    lowStock: query.lowStock,
  });
  return {
    data: {
      mode: "outlet",
      report: "stock",
      view: "on-hand",
      scope,
      range: reportRange(query.from, query.to),
      summary,
      rows: page.data.map((row) => toOnHandRow(outlet, row)),
    },
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
  };
}

type MovementRow = {
  id: string;
  partId: string;
  sku: string;
  name: string;
  unit: string;
  type: string;
  quantityDelta: string;
  unitCost: string;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: Date;
  createdAtCursor: string;
};

function movementConditions(outletId: string, query: StockQuery): SQL[] {
  const { start, end } = jakartaRangeBounds(query.from, query.to);
  const conditions: SQL[] = [
    eq(stockMovements.outletId, outletId),
    gte(stockMovements.createdAt, start),
    lte(stockMovements.createdAt, end),
  ];
  if (query.partId) conditions.push(eq(stockMovements.partId, query.partId));
  return conditions;
}

function toMovementRow(row: MovementRow): StockMovementReportRow {
  return {
    id: row.id,
    part: { id: row.partId, sku: row.sku, name: row.name, unit: row.unit },
    type: row.type as StockMovementReportRow["type"],
    quantityDelta: row.quantityDelta,
    unitCost: row.unitCost,
    referenceType: row.referenceType,
    referenceId: row.referenceId,
    createdAt: row.createdAt.toISOString(),
  };
}

async function getMovementsReport(
  scope: ReportScope,
  query: StockQuery,
): Promise<{ data: StockReportData; nextCursor?: string }> {
  if (scope.mode === "consolidated") {
    throw new ApiError(
      422,
      "REPORT_CONSOLIDATED_VIEW_UNSUPPORTED",
      "Pergerakan stok hanya tersedia untuk satu outlet",
      { view: "movements" },
    );
  }
  const outlet = scope.outlets[0]!;
  const conditions = movementConditions(outlet.id, query);
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    const rawCreatedAt = cursorString(decoded.keys[0] ?? null);
    cursorDate(rawCreatedAt);
    conditions.push(
      sql`(${stockMovements.createdAt}, ${stockMovements.id}) < (${rawCreatedAt}::timestamptz, ${decoded.id}::uuid)`,
    );
  }
  const rows = await getDb()
    .select({
      id: stockMovements.id,
      partId: parts.id,
      sku: parts.sku,
      name: parts.name,
      unit: parts.unit,
      type: stockMovements.type,
      quantityDelta: stockMovements.quantityDelta,
      unitCost: stockMovements.unitCost,
      referenceType: stockMovements.referenceType,
      referenceId: stockMovements.referenceId,
      createdAt: stockMovements.createdAt,
      createdAtCursor: sql<string>`to_char(${stockMovements.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(stockMovements)
    .innerJoin(parts, eq(parts.id, stockMovements.partId))
    .where(and(...conditions))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page[page.length - 1];
  return {
    data: {
      mode: "outlet",
      report: "stock",
      view: "movements",
      scope,
      range: reportRange(query.from, query.to),
      rows: page.map(toMovementRow),
    },
    ...(rows.length > query.limit && last
      ? { nextCursor: encodeCursor([last.createdAtCursor], last.id) }
      : {}),
  };
}

export async function getStockReport(
  actor: Actor,
  scope: ReportScope,
  query: StockQuery,
): Promise<{ data: StockReportData; nextCursor?: string }> {
  return query.view === "movements"
    ? getMovementsReport(scope, query)
    : getOnHandReport(actor, scope, query);
}

export async function countStockOnHandRows(scope: ReportScope, lowStock: boolean): Promise<number> {
  let total = 0;
  for (const outlet of scope.outlets) {
    const summary = await stockSummary(outlet.id, lowStock);
    total += lowStock ? summary.lowStockCount : summary.partCount;
  }
  return total;
}

export async function collectStockOnHandRows(
  actor: Actor,
  scope: ReportScope,
  lowStock: boolean,
): Promise<{ outlet: ReportOutletRef; row: StockOnHandOutletRow }[]> {
  const collected: { outlet: ReportOutletRef; row: StockOnHandOutletRow }[] = [];
  for (const outlet of scope.outlets) {
    let cursor: string | undefined;
    do {
      const page = await listStockPage(actor, outlet.id, { cursor, limit: 100, lowStock });
      for (const row of page.data) collected.push({ outlet, row: toOnHandRow(outlet, row) });
      cursor = page.nextCursor;
    } while (cursor);
  }
  return collected;
}

export async function countStockMovementRows(
  scope: ReportScope,
  query: StockQuery,
): Promise<number> {
  if (scope.mode === "consolidated") return 0;
  const outlet = scope.outlets[0]!;
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(stockMovements)
    .where(and(...movementConditions(outlet.id, query)));
  return row?.count ?? 0;
}

export async function collectStockMovementRows(
  actor: Actor,
  scope: ReportScope,
  query: StockQuery,
): Promise<StockMovementReportRow[]> {
  const collected: StockMovementReportRow[] = [];
  let cursor: string | undefined;
  do {
    const page = await getStockReport(actor, scope, { ...query, cursor, limit: 100 });
    if (page.data.view !== "movements") break;
    collected.push(...page.data.rows);
    cursor = page.nextCursor;
  } while (cursor);
  return collected;
}
