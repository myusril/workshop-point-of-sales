import { randomUUID } from "node:crypto";

import { and, asc, count, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type {
  StockTransfer,
  StockTransferCreateRequest,
  StockTransferLeg,
  StockTransferListResponse,
  StockTransferOptions,
  StockTransferQuery,
  TransferOutletOption,
  TransferProductOption,
} from "@workshop-pos/contracts";
import {
  auditDenial,
  AuthError,
  can,
  CROSS_OUTLET_MESSAGE,
  denialMessage,
  uniqueViolationConstraint,
  type AuthContext,
} from "@workshop-pos/auth";
import {
  appendAuditEntry,
  outlets,
  products,
  stockLedger,
  stockTransfers,
  user,
  type Database,
} from "@workshop-pos/db";

import { canonicalRequestHash } from "@/lib/order-idempotency";

/**
 * Manual inter-outlet stock transfer (ADR-0002 §5, BR-013).
 *
 * One Owner/Admin action posts two append-only ledger rows sharing the
 * transfer document id and code. The source row is negative, the destination
 * row positive, and no order, payment, tax, discount, or revenue row is ever
 * written. Stock-on-hand stays derived from the ledger.
 *
 * Authorization is deny-by-default. Cashier/Mechanic denials are audited here
 * as well as by the route guard; the cross-outlet denial carries ids only.
 */

type TransactionHandle = Parameters<Parameters<Database["transaction"]>[0]>[0];
type TransferRow = typeof stockTransfers.$inferSelect;

const PRODUCT_LOCK_COLUMNS = {
  id: products.id,
  outletId: products.outletId,
  sku: products.sku,
  name: products.name,
  unit: products.unit,
  isActive: products.isActive,
} as const;

const TRANSFER_LEG_TYPES = ["TRANSFER_OUT", "TRANSFER_IN"] as const;

function asDatabase(tx: TransactionHandle): Database {
  return tx as unknown as Database;
}

async function requireTransferPermission(
  db: Database,
  context: AuthContext,
): Promise<void> {
  if (can(context.user.role, "manage_stock")) return;

  await auditDenial(db, context, {
    action: "manage_stock",
    entityType: "stock_transfer",
    entityId: "transfer",
    outletId: context.activeOutletId,
  });
  throw AuthError.forbidden(denialMessage("manage_stock"));
}

function accessCondition(context: AuthContext) {
  const outletIds = context.outletIds;
  if (outletIds.length === 0) {
    return sql`false`;
  }
  return or(
    inArray(stockTransfers.sourceOutletId, outletIds),
    inArray(stockTransfers.destinationOutletId, outletIds),
  );
}

type NormalizedTransferInput = {
  sourceOutletId: string;
  destinationOutletId: string;
  sourceProductId: string;
  destinationProductId: string;
  quantity: number;
  reason: string;
  reference: string | null;
};

function normalizeInput(input: StockTransferCreateRequest): NormalizedTransferInput {
  return {
    sourceOutletId: input.sourceOutletId,
    destinationOutletId: input.destinationOutletId,
    sourceProductId: input.sourceProductId,
    destinationProductId: input.destinationProductId,
    quantity: input.quantity,
    reason: input.reason.trim(),
    reference: input.reference?.trim() || null,
  };
}

function requestHashOf(
  actorId: string,
  input: NormalizedTransferInput,
): string {
  return canonicalRequestHash({
    operation: "inventory.transfer",
    actorId,
    input,
  });
}

function transferCode(): string {
  return `TRF-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

async function stockOnHand(
  db: Database,
  businessId: string,
  outletId: string,
  productId: string,
): Promise<number> {
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${stockLedger.quantityAfter} - ${stockLedger.quantityBefore}), 0)`,
    })
    .from(stockLedger)
    .where(
      and(
        eq(stockLedger.businessId, businessId),
        eq(stockLedger.outletId, outletId),
        eq(stockLedger.productId, productId),
      ),
    );
  return Number(row?.total ?? "0");
}

/** Outlets and existing products a transfer may select. Owner sees inactive outlets. */
export async function listTransferOptions(
  db: Database,
  context: AuthContext,
): Promise<StockTransferOptions> {
  await requireTransferPermission(db, context);
  const businessId = context.user.businessId;

  const outletCondition =
    context.user.role === "OWNER"
      ? or(
          inArray(outlets.id, context.outletIds),
          eq(outlets.isActive, false),
        )
      : inArray(outlets.id, context.outletIds);

  const outletRows = await db
    .select({ id: outlets.id, name: outlets.name, isActive: outlets.isActive })
    .from(outlets)
    .where(and(eq(outlets.businessId, businessId), outletCondition))
    .orderBy(outlets.name);

  const outletIds = outletRows.map((row) => row.id);
  if (outletIds.length === 0) {
    return { outlets: [], products: [] };
  }

  const productRows = await db
    .select({
      id: products.id,
      outletId: products.outletId,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      isActive: products.isActive,
    })
    .from(products)
    .where(
      and(
        eq(products.businessId, businessId),
        inArray(products.outletId, outletIds),
        isNull(products.deletedAt),
      ),
    )
    .orderBy(products.name);

  const stockRows = await db
    .select({
      productId: stockLedger.productId,
      total: sql<string>`coalesce(sum(${stockLedger.quantityAfter} - ${stockLedger.quantityBefore}), 0)`,
    })
    .from(stockLedger)
    .where(
      and(
        eq(stockLedger.businessId, businessId),
        inArray(stockLedger.outletId, outletIds),
      ),
    )
    .groupBy(stockLedger.productId);

  const stockByProduct = new Map(
    stockRows.map((row) => [row.productId, Number(row.total)]),
  );

  const outletOptions: TransferOutletOption[] = outletRows;
  const productOptions: TransferProductOption[] = productRows.map((row) => ({
    ...row,
    stockOnHand: stockByProduct.get(row.id) ?? 0,
  }));

  return { outlets: outletOptions, products: productOptions };
}

interface LegRow {
  transferId: string | null;
  ledgerEntryId: string;
  entryType: "TRANSFER_OUT" | "TRANSFER_IN";
  outletId: string;
  outletName: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  quantityBefore: number;
  quantityAfter: number;
}

async function loadLegs(
  db: Database,
  businessId: string,
  transferIds: readonly string[],
): Promise<Map<string, { out?: StockTransferLeg; in?: StockTransferLeg }>> {
  const result = new Map<
    string,
    { out?: StockTransferLeg; in?: StockTransferLeg }
  >();
  if (transferIds.length === 0) return result;

  const rows = await db
    .select({
      transferId: stockLedger.sourceId,
      ledgerEntryId: stockLedger.id,
      entryType: stockLedger.entryType,
      outletId: stockLedger.outletId,
      outletName: outlets.name,
      productId: stockLedger.productId,
      productName: products.name,
      sku: products.sku,
      unit: products.unit,
      quantityBefore: stockLedger.quantityBefore,
      quantityAfter: stockLedger.quantityAfter,
    })
    .from(stockLedger)
    .innerJoin(products, eq(products.id, stockLedger.productId))
    .innerJoin(outlets, eq(outlets.id, stockLedger.outletId))
    .where(
      and(
        eq(stockLedger.businessId, businessId),
        eq(stockLedger.sourceType, "TRANSFER"),
        inArray(stockLedger.sourceId, [...transferIds]),
        inArray(stockLedger.entryType, [...TRANSFER_LEG_TYPES]),
      ),
    );

  for (const row of rows as LegRow[]) {
    if (!row.transferId) continue;
    const leg: StockTransferLeg = {
      outletId: row.outletId,
      outletName: row.outletName,
      productId: row.productId,
      sku: row.sku,
      productName: row.productName,
      unit: row.unit,
      quantityBefore: row.quantityBefore,
      quantityAfter: row.quantityAfter,
      ledgerEntryId: row.ledgerEntryId,
    };
    const bucket = result.get(row.transferId) ?? {};
    if (row.entryType === "TRANSFER_OUT") bucket.out = leg;
    else bucket.in = leg;
    result.set(row.transferId, bucket);
  }

  return result;
}

function toTransfer(
  row: TransferRow,
  actorName: string,
  legs: { out?: StockTransferLeg; in?: StockTransferLeg },
  replayed: boolean,
): StockTransfer {
  if (!legs.out || !legs.in) {
    throw new Error("Transfer ledger legs are incomplete");
  }
  return {
    id: row.id,
    code: row.code,
    quantity: row.quantity,
    reason: row.reason,
    reference: row.reference,
    actorId: row.createdBy,
    actorName,
    createdAt: row.createdAt.toISOString(),
    source: legs.out,
    destination: legs.in,
    replayed,
  };
}

async function loadTransferByKey(
  db: Database,
  businessId: string,
  sourceOutletId: string,
  actorId: string,
  idempotencyKey: string,
): Promise<TransferRow | null> {
  const [row] = await db
    .select()
    .from(stockTransfers)
    .where(
      and(
        eq(stockTransfers.businessId, businessId),
        eq(stockTransfers.sourceOutletId, sourceOutletId),
        eq(stockTransfers.createdBy, actorId),
        eq(stockTransfers.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function transferResponse(
  db: Database,
  row: TransferRow,
  replayed: boolean,
): Promise<StockTransfer> {
  const [actor] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, row.createdBy))
    .limit(1);
  const legs = await loadLegs(db, row.businessId, [row.id]);
  return toTransfer(row, actor?.name ?? "", legs.get(row.id) ?? {}, replayed);
}

async function resolveReplay(
  db: Database,
  existing: TransferRow,
  requestHash: string,
): Promise<StockTransfer> {
  if (existing.requestHash !== requestHash) {
    throw AuthError.conflict(
      "Kunci idempotensi sudah dipakai untuk transfer dengan isi berbeda. Muat ulang halaman sebelum mencoba lagi.",
    );
  }
  return transferResponse(db, existing, true);
}

interface CreatedTransfer {
  row: TransferRow;
  sourceLeg: StockTransferLeg;
  destinationLeg: StockTransferLeg;
  actorName: string;
}

function createdToTransfer(created: CreatedTransfer): StockTransfer {
  return toTransfer(
    created.row,
    created.actorName,
    { out: created.sourceLeg, in: created.destinationLeg },
    false,
  );
}

/**
 * Posts one transfer atomically. The two product rows are locked in a stable
 * id order so opposite-direction transfers cannot deadlock. A failure leaves
 * both ledgers untouched.
 */
export async function createStockTransfer(
  db: Database,
  context: AuthContext,
  input: StockTransferCreateRequest,
): Promise<StockTransfer> {
  await requireTransferPermission(db, context);

  if (input.sourceOutletId === input.destinationOutletId) {
    throw AuthError.validation({
      destinationOutletId: ["Outlet tujuan harus berbeda dari outlet sumber."],
    });
  }

  const businessId = context.user.businessId;
  const normalized = normalizeInput(input);
  const requestHash = requestHashOf(context.user.id, normalized);

  const sameScope = await loadTransferByKey(
    db,
    businessId,
    normalized.sourceOutletId,
    context.user.id,
    input.idempotencyKey,
  );
  if (sameScope) return resolveReplay(db, sameScope, requestHash);

  // A key that exists in this business under another actor or source outlet is
  // rejected without returning any of the original transfer's data.
  const [foreignKey] = await db
    .select({ id: stockTransfers.id })
    .from(stockTransfers)
    .where(
      and(
        eq(stockTransfers.businessId, businessId),
        eq(stockTransfers.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);
  if (foreignKey) {
    throw AuthError.conflict(
      "Kunci idempotensi sudah digunakan. Gunakan kunci baru untuk transfer ini.",
    );
  }

  const outletRows = await db
    .select({
      id: outlets.id,
      name: outlets.name,
      isActive: outlets.isActive,
    })
    .from(outlets)
    .where(
      and(
        eq(outlets.businessId, businessId),
        inArray(outlets.id, [
          normalized.sourceOutletId,
          normalized.destinationOutletId,
        ]),
      ),
    );
  const sourceOutlet = outletRows.find(
    (row) => row.id === normalized.sourceOutletId,
  );
  const destinationOutlet = outletRows.find(
    (row) => row.id === normalized.destinationOutletId,
  );

  if (!sourceOutlet) throw AuthError.notFound("Outlet sumber tidak ditemukan.");
  if (!destinationOutlet) {
    throw AuthError.notFound("Outlet tujuan tidak ditemukan.");
  }

  if (!destinationOutlet.isActive) {
    if (context.user.role !== "OWNER") {
      await auditDenial(db, context, {
        action: "manage_stock",
        entityType: "stock_transfer",
        entityId: normalized.destinationOutletId,
        outletId: normalized.destinationOutletId,
        crossOutlet: true,
      });
      throw AuthError.forbidden(CROSS_OUTLET_MESSAGE);
    }
    throw AuthError.conflict(
      "Outlet tujuan nonaktif. Aktifkan outlet tujuan sebelum memindahkan stok.",
    );
  }
  if (!context.outletIds.includes(destinationOutlet.id)) {
    await auditDenial(db, context, {
      action: "manage_stock",
      entityType: "stock_transfer",
      entityId: normalized.destinationOutletId,
      outletId: normalized.destinationOutletId,
      crossOutlet: true,
    });
    throw AuthError.forbidden(CROSS_OUTLET_MESSAGE);
  }
  if (!sourceOutlet.isActive) {
    // D-16: a deactivated outlet accepts transfer-out only from the Owner.
    if (context.user.role !== "OWNER") {
      await auditDenial(db, context, {
        action: "manage_stock",
        entityType: "stock_transfer",
        entityId: normalized.sourceOutletId,
        outletId: normalized.sourceOutletId,
        crossOutlet: true,
      });
      throw AuthError.forbidden(CROSS_OUTLET_MESSAGE);
    }
  } else if (!context.outletIds.includes(sourceOutlet.id)) {
    await auditDenial(db, context, {
      action: "manage_stock",
      entityType: "stock_transfer",
      entityId: normalized.sourceOutletId,
      outletId: normalized.sourceOutletId,
      crossOutlet: true,
    });
    throw AuthError.forbidden(CROSS_OUTLET_MESSAGE);
  }

  const productRows = await db
    .select(PRODUCT_LOCK_COLUMNS)
    .from(products)
    .where(
      and(
        eq(products.businessId, businessId),
        inArray(products.id, [
          normalized.sourceProductId,
          normalized.destinationProductId,
        ]),
        isNull(products.deletedAt),
      ),
    );
  const sourceProduct = productRows.find(
    (row) => row.id === normalized.sourceProductId,
  );
  const destinationProduct = productRows.find(
    (row) => row.id === normalized.destinationProductId,
  );

  if (!sourceProduct || sourceProduct.outletId !== sourceOutlet.id) {
    throw AuthError.conflict(
      "Produk sumber tidak ditemukan di outlet sumber. Pilih produk yang terdaftar di outlet tersebut.",
    );
  }
  if (
    !destinationProduct ||
    destinationProduct.outletId !== destinationOutlet.id
  ) {
    throw AuthError.conflict(
      "Produk tujuan harus sudah ada di outlet tujuan. Buat produk di outlet tujuan terlebih dahulu; transfer tidak membuat produk otomatis.",
    );
  }
  if (!destinationProduct.isActive) {
    throw AuthError.conflict(
      "Produk tujuan nonaktif. Aktifkan produk tujuan atau pilih produk lain; transfer tidak membuat produk otomatis.",
    );
  }

  let outcome: StockTransfer | { existingId: string };
  try {
    outcome = await db.transaction(async (tx) => {
      const handle = asDatabase(tx);

      const existingInTx = await loadTransferByKey(
        handle,
        businessId,
        normalized.sourceOutletId,
        context.user.id,
        input.idempotencyKey,
      );
      if (existingInTx) {
        if (existingInTx.requestHash !== requestHash) {
          throw AuthError.conflict(
            "Kunci idempotensi sudah dipakai untuk transfer dengan isi berbeda. Muat ulang halaman sebelum mencoba lagi.",
          );
        }
        return { existingId: existingInTx.id };
      }

      const locked = await tx
        .select(PRODUCT_LOCK_COLUMNS)
        .from(products)
        .where(
          and(
            eq(products.businessId, businessId),
            inArray(products.id, [
              normalized.sourceProductId,
              normalized.destinationProductId,
            ]),
            isNull(products.deletedAt),
          ),
        )
        .orderBy(asc(products.id))
        .for("update");

      const lockedSource = locked.find(
        (row) => row.id === normalized.sourceProductId,
      );
      const lockedDestination = locked.find(
        (row) => row.id === normalized.destinationProductId,
      );

      if (
        !lockedSource ||
        lockedSource.outletId !== sourceOutlet.id ||
        !lockedDestination ||
        lockedDestination.outletId !== destinationOutlet.id ||
        !lockedDestination.isActive
      ) {
        throw AuthError.conflict(
          "Produk sumber atau tujuan berubah. Muat ulang halaman dan pilih produk yang masih aktif di outletnya.",
        );
      }

      const sourceBefore = await stockOnHand(
        handle,
        businessId,
        sourceOutlet.id,
        lockedSource.id,
      );
      const destinationBefore = await stockOnHand(
        handle,
        businessId,
        destinationOutlet.id,
        lockedDestination.id,
      );

      if (sourceBefore < normalized.quantity) {
        throw AuthError.conflict(
          `Stok ${lockedSource.name} (${lockedSource.sku}) tidak mencukupi. Tersedia ${sourceBefore}, diminta ${normalized.quantity}. Tidak ada perubahan stok yang disimpan.`,
        );
      }

      const code = transferCode();
      const [transfer] = await tx
        .insert(stockTransfers)
        .values({
          businessId,
          code,
          sourceOutletId: sourceOutlet.id,
          destinationOutletId: destinationOutlet.id,
          sourceProductId: lockedSource.id,
          destinationProductId: lockedDestination.id,
          quantity: normalized.quantity,
          reason: normalized.reason,
          reference: normalized.reference,
          idempotencyKey: input.idempotencyKey,
          requestHash,
          createdBy: context.user.id,
        })
        .returning();

      if (!transfer) throw new Error("Transfer insert returned no row");

      const [sourceEntry] = await tx
        .insert(stockLedger)
        .values({
          businessId,
          outletId: sourceOutlet.id,
          productId: lockedSource.id,
          entryType: "TRANSFER_OUT",
          quantityBefore: sourceBefore,
          quantityAfter: sourceBefore - normalized.quantity,
          override: false,
          reason: normalized.reason,
          sourceType: "TRANSFER",
          sourceId: transfer.id,
          sourceRef: transfer.code,
          orderLineId: null,
          createdBy: context.user.id,
        })
        .returning({ id: stockLedger.id });

      const [destinationEntry] = await tx
        .insert(stockLedger)
        .values({
          businessId,
          outletId: destinationOutlet.id,
          productId: lockedDestination.id,
          entryType: "TRANSFER_IN",
          quantityBefore: destinationBefore,
          quantityAfter: destinationBefore + normalized.quantity,
          override: false,
          reason: normalized.reason,
          sourceType: "TRANSFER",
          sourceId: transfer.id,
          sourceRef: transfer.code,
          orderLineId: null,
          createdBy: context.user.id,
        })
        .returning({ id: stockLedger.id });

      if (!sourceEntry || !destinationEntry) {
        throw new Error("Transfer ledger insert returned no row");
      }

      await appendAuditEntry(
        handle,
        { businessId, outletIds: [sourceOutlet.id, destinationOutlet.id] },
        {
          action: "inventory.transfer",
          entityType: "stock_transfer",
          entityId: transfer.id,
          actorId: context.user.id,
          outletId: sourceOutlet.id,
          reason: normalized.reason,
          before: {
            sourceStockOnHand: sourceBefore,
            destinationStockOnHand: destinationBefore,
          },
          after: {
            code: transfer.code,
            quantity: normalized.quantity,
            reference: normalized.reference,
            sourceOutletId: sourceOutlet.id,
            destinationOutletId: destinationOutlet.id,
            sourceProductId: lockedSource.id,
            destinationProductId: lockedDestination.id,
            sourceStockOnHand: sourceBefore - normalized.quantity,
            destinationStockOnHand: destinationBefore + normalized.quantity,
            sourceLedgerEntryId: sourceEntry.id,
            destinationLedgerEntryId: destinationEntry.id,
          },
        },
      );

      return createdToTransfer({
        row: transfer,
        sourceLeg: {
          outletId: sourceOutlet.id,
          outletName: sourceOutlet.name,
          productId: lockedSource.id,
          sku: lockedSource.sku,
          productName: lockedSource.name,
          unit: lockedSource.unit,
          quantityBefore: sourceBefore,
          quantityAfter: sourceBefore - normalized.quantity,
          ledgerEntryId: sourceEntry.id,
        },
        destinationLeg: {
          outletId: destinationOutlet.id,
          outletName: destinationOutlet.name,
          productId: lockedDestination.id,
          sku: lockedDestination.sku,
          productName: lockedDestination.name,
          unit: lockedDestination.unit,
          quantityBefore: destinationBefore,
          quantityAfter: destinationBefore + normalized.quantity,
          ledgerEntryId: destinationEntry.id,
        },
        actorName: context.user.name,
      });
    });
  } catch (error) {
    const constraint = uniqueViolationConstraint(error);
    if (constraint === "stock_transfers_business_source_actor_key_unique") {
      const replay = await loadTransferByKey(
        db,
        businessId,
        normalized.sourceOutletId,
        context.user.id,
        input.idempotencyKey,
      );
      if (replay) return resolveReplay(db, replay, requestHash);
      throw AuthError.conflict(
        "Transfer dengan kunci ini sudah tercatat. Muat ulang halaman.",
      );
    }
    if (constraint === "stock_transfers_business_code_unique") {
      throw AuthError.conflict(
        "Kode transfer bentrok. Coba simpan sekali lagi; tidak ada perubahan stok yang disimpan.",
      );
    }
    throw error;
  }

  if ("existingId" in outcome) {
    const existing = await loadTransferByKey(
      db,
      businessId,
      normalized.sourceOutletId,
      context.user.id,
      input.idempotencyKey,
    );
    if (!existing) throw AuthError.conflict("Transfer tidak ditemukan.");
    return resolveReplay(db, existing, requestHash);
  }

  return outcome;
}

/** Transfers touching an outlet in the caller's scope, newest first. */
export async function listStockTransfers(
  db: Database,
  context: AuthContext,
  query: StockTransferQuery,
): Promise<StockTransferListResponse> {
  await requireTransferPermission(db, context);

  const where = and(
    eq(stockTransfers.businessId, context.user.businessId),
    accessCondition(context),
  );
  const offset = (query.page - 1) * query.pageSize;

  const [totalRow, rows] = await Promise.all([
    db
      .select({ value: count() })
      .from(stockTransfers)
      .where(and(eq(stockTransfers.businessId, context.user.businessId), accessCondition(context))),
    db
      .select({ transfer: stockTransfers, actorName: user.name })
      .from(stockTransfers)
      .innerJoin(user, eq(user.id, stockTransfers.createdBy))
      .where(where)
      .orderBy(desc(stockTransfers.createdAt), desc(stockTransfers.id))
      .limit(query.pageSize)
      .offset(offset),
  ]);

  const legs = await loadLegs(
    db,
    context.user.businessId,
    rows.map((row) => row.transfer.id),
  );

  const total = totalRow[0]?.value ?? 0;
  return {
    items: rows.map((row) =>
      toTransfer(
        row.transfer,
        row.actorName,
        legs.get(row.transfer.id) ?? {},
        false,
      ),
    ),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

export async function getStockTransfer(
  db: Database,
  context: AuthContext,
  id: string,
): Promise<StockTransfer> {
  await requireTransferPermission(db, context);

  const [row] = await db
    .select()
    .from(stockTransfers)
    .where(
      and(
        eq(stockTransfers.id, id),
        eq(stockTransfers.businessId, context.user.businessId),
        accessCondition(context),
      ),
    )
    .limit(1);

  if (!row) throw AuthError.notFound("Transfer tidak ditemukan.");
  return transferResponse(db, row, false);
}
