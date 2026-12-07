import { and, asc, desc, eq, gt, ilike, isNotNull, lt, or, type SQL } from "drizzle-orm";
import type {
  StockAdjustmentInput,
  StockListQuery,
  StockMovement,
  StockRow,
} from "@workshop/contracts";
import {
  canAdjustStock,
  canReadStock,
  formatQuantity,
  parseQuantity,
  parseSignedQuantity,
  type Actor,
} from "@workshop/domain";
import { getDb } from "../db/index";
import { auditEvents, inventoryStock, parts, stockMovements } from "../db/schema";
import { ApiError, forbidden, notFound } from "../errors";
import { cursorDate, cursorString, decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet } from "./outlet-scope";

const stockPartColumns = {
  partId: parts.id,
  sku: parts.sku,
  name: parts.name,
  unit: parts.unit,
  costPrice: parts.costPrice,
  sellingPrice: parts.sellingPrice,
  isActive: parts.isActive,
  stockId: inventoryStock.id,
  quantityOnHand: inventoryStock.quantityOnHand,
  minimumQuantity: inventoryStock.minimumQuantity,
};

type StockPartRow = {
  partId: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: string;
  sellingPrice: string;
  isActive: boolean;
  stockId: string | null;
  quantityOnHand: string | null;
  minimumQuantity: string | null;
};

function toStockRow(row: StockPartRow): StockRow {
  const quantityOnHand = row.quantityOnHand ?? "0";
  const minimumQuantity = row.minimumQuantity ?? "0";
  return {
    part: {
      id: row.partId,
      sku: row.sku,
      name: row.name,
      unit: row.unit,
      costPrice: row.costPrice,
      sellingPrice: row.sellingPrice,
      isActive: row.isActive,
    },
    quantityOnHand,
    minimumQuantity,
    lowStock: row.stockId !== null && compareQuantity(quantityOnHand, minimumQuantity) < 0,
  };
}

function compareQuantity(left: string, right: string): -1 | 0 | 1 {
  const a = parseSignedQuantity(left);
  const b = parseSignedQuantity(right);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export async function listStockPage(
  actor: Actor,
  outletId: string,
  query: StockListQuery,
): Promise<{ data: StockRow[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadStock(actor, outletId)) throw forbidden("STOCK_READ_FORBIDDEN");

  const conditions: SQL[] = [eq(parts.isActive, true)];
  if (query.q) {
    conditions.push(or(ilike(parts.sku, `%${query.q}%`), ilike(parts.name, `%${query.q}%`)) as SQL);
  }
  if (query.lowStock === true) {
    conditions.push(isNotNull(inventoryStock.id) as SQL);
    conditions.push(lt(inventoryStock.quantityOnHand, inventoryStock.minimumQuantity) as SQL);
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const partName = cursorString(cursor.keys[0] ?? null);
    conditions.push(
      or(gt(parts.name, partName), and(eq(parts.name, partName), gt(parts.id, cursor.id))) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select(stockPartColumns)
    .from(parts)
    .leftJoin(
      inventoryStock,
      and(eq(inventoryStock.partId, parts.id), eq(inventoryStock.outletId, outletId)),
    )
    .where(and(...conditions))
    .orderBy(asc(parts.name), asc(parts.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map(toStockRow),
    ...(rows.length > limit && last ? { nextCursor: encodeCursor([last.name], last.partId) } : {}),
  };
}

export async function listStockMovementsPage(
  actor: Actor,
  outletId: string,
  partId: string,
  query: { cursor?: string; limit: number },
): Promise<{ data: StockMovement[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadStock(actor, outletId)) throw forbidden("STOCK_READ_FORBIDDEN");
  const [part] = await getDb()
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.id, partId))
    .limit(1);
  if (!part) throw notFound("PART_NOT_FOUND");

  const conditions: SQL[] = [
    eq(stockMovements.outletId, outletId),
    eq(stockMovements.partId, partId),
  ];
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(stockMovements.createdAt, createdAt),
        and(eq(stockMovements.createdAt, createdAt), lt(stockMovements.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select({
      id: stockMovements.id,
      partId: stockMovements.partId,
      type: stockMovements.type,
      quantityDelta: stockMovements.quantityDelta,
      unitCost: stockMovements.unitCost,
      referenceType: stockMovements.referenceType,
      referenceId: stockMovements.referenceId,
      note: stockMovements.note,
      createdBy: stockMovements.createdBy,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .where(and(...conditions))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map((row) => ({
      id: row.id,
      partId: row.partId,
      type: row.type as StockMovement["type"],
      quantityDelta: row.quantityDelta,
      unitCost: row.unitCost,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      note: row.note,
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
    })),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.createdAt.toISOString()], last.id) }
      : {}),
  };
}

export async function adjustStock(
  actor: Actor,
  outletId: string,
  input: StockAdjustmentInput,
): Promise<{ movementId: string; partId: string; quantityDelta: string; quantityOnHand: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canAdjustStock(actor, outletId)) throw forbidden("STOCK_WRITE_FORBIDDEN");

  return getDb().transaction(async (tx) => {
    const [part] = await tx
      .select({ id: parts.id })
      .from(parts)
      .where(eq(parts.id, input.partId))
      .limit(1);
    if (!part) throw notFound("PART_NOT_FOUND");

    await tx
      .insert(inventoryStock)
      .values({ outletId, partId: input.partId, quantityOnHand: "0", minimumQuantity: "0" })
      .onConflictDoNothing();

    const [stock] = await tx
      .select({
        id: inventoryStock.id,
        quantityOnHand: inventoryStock.quantityOnHand,
      })
      .from(inventoryStock)
      .where(and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, input.partId)))
      .for("update")
      .limit(1);
    if (!stock) throw new Error("Stock row missing after insert");

    const current = parseSignedQuantity(stock.quantityOnHand);
    const negativeDelta = input.quantityDelta.startsWith("-");
    const magnitude = parseQuantity(
      negativeDelta ? input.quantityDelta.slice(1) : input.quantityDelta,
    );
    const next = current + (negativeDelta ? -magnitude : magnitude);
    if (next < 0n) {
      throw new ApiError(409, "STOCK_INSUFFICIENT", "Stok tidak mencukupi untuk penyesuaian ini", {
        partId: input.partId,
        requested: input.quantityDelta,
        available: formatQuantity(current),
      });
    }
    const quantityOnHand = formatQuantity(next);

    await tx
      .update(inventoryStock)
      .set({ quantityOnHand, updatedAt: new Date() })
      .where(eq(inventoryStock.id, stock.id));

    const [movement] = await tx
      .insert(stockMovements)
      .values({
        outletId,
        partId: input.partId,
        type: "adjustment",
        quantityDelta: input.quantityDelta,
        unitCost: input.unitCost,
        referenceType: null,
        referenceId: null,
        note: input.reason,
        createdBy: actor.userId,
      })
      .returning({ id: stockMovements.id });
    if (!movement) throw new Error("Stock movement insert returned no row");

    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "stock.adjustment",
      entityType: "inventory_stock",
      entityId: stock.id,
      metadata: {
        partId: input.partId,
        movementId: movement.id,
        quantityDelta: input.quantityDelta,
        unitCost: input.unitCost,
        quantityOnHandAfter: quantityOnHand,
      },
    });

    return {
      movementId: movement.id,
      partId: input.partId,
      quantityDelta: input.quantityDelta,
      quantityOnHand,
    };
  });
}
