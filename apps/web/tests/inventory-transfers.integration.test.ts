import { fileURLToPath } from "node:url";

import { and, count, eq, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AuthContext, AuthError } from "@workshop-pos/auth";
import type { StockTransferCreateRequest, StaffRole } from "@workshop-pos/contracts";
import type { Database } from "@workshop-pos/db";

import type * as AuthModule from "@workshop-pos/auth";
import type * as DbModule from "@workshop-pos/db";
import type * as InventoryModule from "../app/api/v1/inventory/_lib/inventory-service";
import type * as ReportModule from "../lib/report-service";
import type * as TransferModule from "../app/api/v1/inventory/transfers/_lib/transfer-service";

/**
 * P6 manual transfer service coverage (ADR-0002 §5).
 *
 * Proves the atomic paired ledger, non-negative source, destination mapping,
 * idempotent replay/mismatch, role and cross-outlet denial with audit, no
 * revenue, and the outlet-scoped ledger links. This file owns its schema
 * lifecycle and refuses a database name without the `_test` suffix.
 */

const TEST_DATABASE_URL =
  process.env.INTEGRATION_DATABASE_URL ??
  "postgresql://workshop:workshop@127.0.0.1:55432/workshop_pos_test";
process.env.INTEGRATION_DATABASE_URL = TEST_DATABASE_URL;
process.env.DATABASE_URL = TEST_DATABASE_URL;

const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../../packages/db/drizzle", import.meta.url),
);

function assertTestDatabase(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Integration database URL is not valid (credentials not echoed)");
  }
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!name.endsWith("_test")) {
    throw new Error(`This integration file refuses database "${name}"`);
  }
}

const BUSINESS_ID = "e6000000-0000-4000-8000-000000000001";
const OTHER_BUSINESS_ID = "e6000000-0000-4000-8000-000000000002";
const OUTLET_A = "e6000000-0000-4000-8000-000000000010";
const OUTLET_B = "e6000000-0000-4000-8000-000000000011";
const OUTLET_INACTIVE_SOURCE = "e6000000-0000-4000-8000-000000000012";

const OWNER_ID = "p6_owner";
const ADMIN_ID = "p6_admin";
const CASHIER_ID = "p6_cashier";
const MECHANIC_ID = "p6_mechanic";

const PRODUCT_A = "e6000000-0000-4000-8000-000000000020";
const PRODUCT_B = "e6000000-0000-4000-8000-000000000021";
const PRODUCT_B_INACTIVE = "e6000000-0000-4000-8000-000000000022";
const PRODUCT_CONCURRENT = "e6000000-0000-4000-8000-000000000023";
const PRODUCT_INACTIVE_OUTLET = "e6000000-0000-4000-8000-000000000024";
const PRODUCT_NO_DEST = "e6000000-0000-4000-8000-000000000025";
const PRODUCT_RACE = "e6000000-0000-4000-8000-000000000026";

const ORDER_RACE_ID = "e6000000-0000-4000-8000-000000000030";
const ORDER_LINE_RACE_ID = "e6000000-0000-4000-8000-000000000031";

let db: Database;
let pool: Pool;
let tables: typeof DbModule;
let auth: typeof AuthModule;
let inventory: typeof InventoryModule;
let reports: typeof ReportModule;
let transfers: typeof TransferModule;

let ownerAtA: AuthContext;
let ownerAtB: AuthContext;
let adminAtA: AuthContext;
let adminOnlyA: AuthContext;
let cashierAtA: AuthContext;
let mechanicAtA: AuthContext;

function makeContext(
  id: string,
  name: string,
  role: StaffRole,
  outletIds: string[],
  activeOutletId: string | null,
): AuthContext {
  return {
    user: {
      id,
      name,
      email: `${id}@example.com`,
      username: null,
      phone: "081200007001",
      role,
      businessId: BUSINESS_ID,
    },
    method: "web",
    activeOutletId,
    outletIds,
    outlets: outletIds.map((outletId) => ({
      id: outletId,
      name: outletId === OUTLET_B ? "Outlet Tujuan" : "Outlet Sumber",
      isActive: true,
    })),
    idleTimeoutMinutes: 30,
    sessionExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
}

function errorChainMessage(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (current instanceof Error) parts.push(current.message);
    current =
      typeof current === "object" && current !== null && "cause" in current
        ? (current as { cause?: unknown }).cause
        : null;
  }
  return parts.join(" | ");
}

async function expectRejection(
  run: () => Promise<unknown>,
  code: string,
): Promise<AuthError> {
  try {
    await run();
  } catch (error) {
    if (!auth.isAuthError(error)) throw error;
    expect(error.code).toBe(code);
    return error;
  }
  throw new Error(`Expected ${code} but the call resolved`);
}

function transferInput(
  overrides: Partial<StockTransferCreateRequest> = {},
): StockTransferCreateRequest {
  return {
    sourceOutletId: OUTLET_A,
    destinationOutletId: OUTLET_B,
    sourceProductId: PRODUCT_A,
    destinationProductId: PRODUCT_B,
    quantity: 3,
    reason: "Pindah stok ke cabang",
    idempotencyKey: `key-${Math.random().toString(36).slice(2)}-p6`,
    ...overrides,
  };
}

async function stockOf(outletId: string, productId: string): Promise<number> {
  const [row] = await db
    .select({
      value: sql<string>`coalesce(sum(${tables.stockLedger.quantityAfter} - ${tables.stockLedger.quantityBefore}), 0)`,
    })
    .from(tables.stockLedger)
    .where(
      and(
        eq(tables.stockLedger.outletId, outletId),
        eq(tables.stockLedger.productId, productId),
      ),
    );
  return Number(row?.value ?? "0");
}

async function countRows(table: PgTable): Promise<number> {
  const [row] = await db.select({ value: count() }).from(table);
  return row?.value ?? 0;
}

async function denialAuditCount(): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(tables.auditLog)
    .where(
      and(
        eq(tables.auditLog.action, "rbac.denied"),
        eq(tables.auditLog.actorId, CASHIER_ID),
      ),
    );
  return row?.value ?? 0;
}

beforeAll(async () => {
  assertTestDatabase(TEST_DATABASE_URL);
  tables = await import("@workshop-pos/db");
  auth = await import("@workshop-pos/auth");
  inventory = await import("../app/api/v1/inventory/_lib/inventory-service");
  reports = await import("../lib/report-service");
  transfers = await import(
    "../app/api/v1/inventory/transfers/_lib/transfer-service"
  );
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");

  const resetPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 1 });
  try {
    await resetPool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
    await resetPool.query("DROP SCHEMA IF EXISTS public CASCADE");
    await resetPool.query("CREATE SCHEMA public");
  } finally {
    await resetPool.end();
  }

  const client = tables.createDatabaseClient(TEST_DATABASE_URL);
  db = client.db;
  pool = client.pool;
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  await db.insert(tables.businesses).values([
    { id: BUSINESS_ID, name: "Bengkel Uji Transfer Web" },
    { id: OTHER_BUSINESS_ID, name: "Bengkel Lain" },
  ]);
  await db.insert(tables.outlets).values([
    { id: OUTLET_A, businessId: BUSINESS_ID, name: "Outlet Sumber" },
    { id: OUTLET_B, businessId: BUSINESS_ID, name: "Outlet Tujuan" },
    {
      id: OUTLET_INACTIVE_SOURCE,
      businessId: BUSINESS_ID,
      name: "Outlet Sumber Nonaktif",
      isActive: false,
    },
  ]);
  await db.insert(tables.user).values([
    {
      id: OWNER_ID,
      name: "Rina Uji",
      email: "owner.p6.web@example.com",
      businessId: BUSINESS_ID,
      role: "OWNER",
      phone: "081200007011",
    },
    {
      id: ADMIN_ID,
      name: "Andi Uji",
      email: "admin.p6.web@example.com",
      businessId: BUSINESS_ID,
      role: "ADMIN",
      phone: "081200007012",
    },
    {
      id: CASHIER_ID,
      name: "Dewi Uji",
      email: "cashier.p6.web@example.com",
      businessId: BUSINESS_ID,
      role: "CASHIER",
      phone: "081200007013",
    },
    {
      id: MECHANIC_ID,
      name: "Agus Uji",
      email: "mechanic.p6.web@example.com",
      businessId: BUSINESS_ID,
      role: "MECHANIC",
      phone: "081200007014",
    },
  ]);
  await db.insert(tables.products).values([
    {
      id: PRODUCT_A,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      sku: "SRC-001",
      name: "Kampas Rem Sumber",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_B,
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      sku: "DST-001",
      name: "Kampas Rem Tujuan",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_B_INACTIVE,
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      sku: "DST-OFF",
      name: "Produk Tujuan Nonaktif",
      cost: 10000n,
      price: 15000n,
      isActive: false,
    },
    {
      id: PRODUCT_CONCURRENT,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      sku: "SRC-CONC",
      name: "Produk Transfer Bersamaan",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_INACTIVE_OUTLET,
      businessId: BUSINESS_ID,
      outletId: OUTLET_INACTIVE_SOURCE,
      sku: "OFF-001",
      name: "Produk Outlet Nonaktif",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_NO_DEST,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      sku: "SRC-NODEST",
      name: "Produk Tanpa Tujuan",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_RACE,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      sku: "SRC-RACE",
      name: "Produk Balapan Stok",
      cost: 10000n,
      price: 15000n,
    },
  ]);

  await db.insert(tables.orders).values({
    id: ORDER_RACE_ID,
    businessId: BUSINESS_ID,
    outletId: OUTLET_A,
    kind: "SALE",
    taxRate: 0,
    subtotal: 0n,
    discountTotal: 0n,
    taxTotal: 0n,
    total: 0n,
    createdBy: OWNER_ID,
  });
  await db.insert(tables.orderLines).values({
    id: ORDER_LINE_RACE_ID,
    orderId: ORDER_RACE_ID,
    lineType: "PRODUCT",
    productId: PRODUCT_RACE,
    description: "Produk balapan stok",
    quantity: 3,
    unitPrice: 0n,
    lineTotal: 0n,
  });

  ownerAtA = makeContext(OWNER_ID, "Rina Uji", "OWNER", [OUTLET_A, OUTLET_B], OUTLET_A);
  ownerAtB = makeContext(OWNER_ID, "Rina Uji", "OWNER", [OUTLET_A, OUTLET_B], OUTLET_B);
  adminAtA = makeContext(ADMIN_ID, "Andi Uji", "ADMIN", [OUTLET_A, OUTLET_B], OUTLET_A);
  adminOnlyA = makeContext(ADMIN_ID, "Andi Uji", "ADMIN", [OUTLET_A], OUTLET_A);
  cashierAtA = makeContext(CASHIER_ID, "Dewi Uji", "CASHIER", [OUTLET_A], OUTLET_A);
  mechanicAtA = makeContext(MECHANIC_ID, "Agus Uji", "MECHANIC", [OUTLET_A], OUTLET_A);

  // Opening stock: 10 at A/PRODUCT_A, 2 at B/PRODUCT_B, 5 at A/PRODUCT_CONCURRENT,
  // and 4 at the inactive source outlet.
  await db.insert(tables.stockLedger).values([
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      productId: PRODUCT_A,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 10,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      productId: PRODUCT_B,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 2,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      productId: PRODUCT_CONCURRENT,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 5,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      productId: PRODUCT_NO_DEST,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 5,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      productId: PRODUCT_RACE,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 5,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
    {
      businessId: BUSINESS_ID,
      outletId: OUTLET_INACTIVE_SOURCE,
      productId: PRODUCT_INACTIVE_OUTLET,
      entryType: "STOCK_IN",
      quantityBefore: 0,
      quantityAfter: 4,
      sourceType: "STOCK_IN",
      createdBy: OWNER_ID,
    },
  ]);
});

afterAll(async () => {
  await pool.end();
});

describe("manual stock transfer service", () => {
  it("posts one document, two ledger legs, and an audit row with no revenue", async () => {
    const before = {
      orders: await countRows(tables.orders),
      payments: await countRows(tables.payments),
      refunds: await countRows(tables.refunds),
    };
    const sourceBefore = await stockOf(OUTLET_A, PRODUCT_A);
    const destinationBefore = await stockOf(OUTLET_B, PRODUCT_B);

    const transfer = await transfers.createStockTransfer(
      db,
      ownerAtA,
      transferInput({ idempotencyKey: "happy-path-key-0001" }),
    );

    expect(transfer.replayed).toBe(false);
    expect(transfer.code).toMatch(/^TRF-[0-9A-F]{12}$/);
    expect(transfer.source.quantityBefore).toBe(sourceBefore);
    expect(transfer.source.quantityAfter).toBe(sourceBefore - 3);
    expect(transfer.destination.quantityBefore).toBe(destinationBefore);
    expect(transfer.destination.quantityAfter).toBe(destinationBefore + 3);
    expect(transfer.source.outletName).toBe("Outlet Sumber");
    expect(transfer.destination.outletName).toBe("Outlet Tujuan");
    expect(await stockOf(OUTLET_A, PRODUCT_A)).toBe(sourceBefore - 3);
    expect(await stockOf(OUTLET_B, PRODUCT_B)).toBe(destinationBefore + 3);

    const rows = await db
      .select()
      .from(tables.stockLedger)
      .where(eq(tables.stockLedger.sourceId, transfer.id));
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.entryType).sort()).toEqual([
      "TRANSFER_IN",
      "TRANSFER_OUT",
    ]);
    expect(rows.every((row) => row.sourceType === "TRANSFER")).toBe(true);
    expect(rows.every((row) => row.orderLineId === null)).toBe(true);
    expect(rows.every((row) => row.override === false)).toBe(true);
    expect(new Set(rows.map((row) => row.sourceRef))).toEqual(
      new Set([transfer.code]),
    );

    expect(await countRows(tables.stockTransfers)).toBe(1);
    expect(await countRows(tables.orders)).toBe(before.orders);
    expect(await countRows(tables.payments)).toBe(before.payments);
    expect(await countRows(tables.refunds)).toBe(before.refunds);

    const [audit] = await db
      .select()
      .from(tables.auditLog)
      .where(eq(tables.auditLog.action, "inventory.transfer"));
    expect(audit?.entityType).toBe("stock_transfer");
    expect(audit?.entityId).toBe(transfer.id);
    expect(audit?.reason).toBe("Pindah stok ke cabang");
    expect(audit?.outletId).toBe(OUTLET_A);

    // The stock valuation moves with both legs; sales and end-of-day stay zero.
    const valuationA = await reports.getStockValuationReport(db, ownerAtA, {
      asOf: "2099-12-31",
    });
    const valuationB = await reports.getStockValuationReport(db, ownerAtB, {
      asOf: "2099-12-31",
    });
    expect(
      valuationA.items.find((item) => item.productId === PRODUCT_A)?.onHand,
    ).toBe(sourceBefore - 3);
    expect(
      valuationB.items.find((item) => item.productId === PRODUCT_B)?.onHand,
    ).toBe(destinationBefore + 3);

    const daily = await reports.getDailySalesReport(db, ownerAtA, {
      from: "2026-11-30",
      to: "2026-11-30",
    });
    expect(daily.totals.figures.netSales).toBe("0");
  });

  it("replays the same key and content without a second pair, but rejects changed content", async () => {
    const input = transferInput({ idempotencyKey: "replay-key-0001" });
    const first = await transfers.createStockTransfer(db, ownerAtA, input);
    const ledgerBefore = await countRows(tables.stockLedger);

    const replay = await transfers.createStockTransfer(db, ownerAtA, input);
    expect(replay.id).toBe(first.id);
    expect(replay.replayed).toBe(true);
    expect(await countRows(tables.stockLedger)).toBe(ledgerBefore);
    expect(await countRows(tables.stockTransfers)).toBe(2);

    const changed = await expectRejection(
      () =>
        transfers.createStockTransfer(db, ownerAtA, {
          ...input,
          quantity: 2,
        }),
      "CONFLICT",
    );
    expect(changed.message).toContain("isi berbeda");
    expect(await countRows(tables.stockLedger)).toBe(ledgerBefore);
  });

  it("rejects another actor's key without exposing the original transfer", async () => {
    const input = transferInput({ idempotencyKey: "cross-actor-key-0001" });
    const original = await transfers.createStockTransfer(db, ownerAtA, input);

    const denied = await expectRejection(
      () => transfers.createStockTransfer(db, adminAtA, input),
      "CONFLICT",
    );
    expect(denied.message).not.toContain(original.code);
    expect(denied.message).not.toContain(original.id);

    // No row is created under the second actor's scope.
    const [row] = await db
      .select({ value: count() })
      .from(tables.stockTransfers)
      .where(eq(tables.stockTransfers.createdBy, ADMIN_ID));
    expect(row?.value ?? 0).toBe(0);
  });

  it("denies Cashier and Mechanic and audits both attempts", async () => {
    const cashierAuditBefore = await denialAuditCount();
    const cashier = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          cashierAtA,
          transferInput({ idempotencyKey: "cashier-key-0001" }),
        ),
      "FORBIDDEN",
    );
    expect(cashier.message).toContain("izin");
    expect(await denialAuditCount()).toBe(cashierAuditBefore + 1);

    const mechanic = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          mechanicAtA,
          transferInput({ idempotencyKey: "mechanic-key-0001" }),
        ),
      "FORBIDDEN",
    );
    expect(mechanic.message).toContain("izin");

    await expectRejection(
      () => transfers.listStockTransfers(db, cashierAtA, { page: 1, pageSize: 25 }),
      "FORBIDDEN",
    );
    await expectRejection(
      () => transfers.listTransferOptions(db, mechanicAtA),
      "FORBIDDEN",
    );
  });

  it("denies a destination outlet outside the actor's scope and audits it", async () => {
    const denied = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          adminOnlyA,
          transferInput({ idempotencyKey: "cross-outlet-key-0001" }),
        ),
      "FORBIDDEN",
    );
    expect(denied.message).toContain("outlet");

    const [audit] = await db
      .select()
      .from(tables.auditLog)
      .where(
        and(
          eq(tables.auditLog.action, "rbac.cross_outlet_denied"),
          eq(tables.auditLog.actorId, ADMIN_ID),
        ),
      );
    expect(audit?.outletId).toBe(OUTLET_A);
  });

  it("blocks insufficient source stock and writes nothing", async () => {
    const before = await countRows(tables.stockTransfers);
    const ledgerBefore = await countRows(tables.stockLedger);

    const failure = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          ownerAtA,
          transferInput({ quantity: 999, idempotencyKey: "insufficient-key-0001" }),
        ),
      "CONFLICT",
    );
    expect(failure.message).toContain("tidak mencukupi");
    expect(await countRows(tables.stockTransfers)).toBe(before);
    expect(await countRows(tables.stockLedger)).toBe(ledgerBefore);
  });

  it("blocks a missing, inactive, or deleted destination product and never auto-creates", async () => {
    const productCountBefore = await countRows(tables.products);
    const transferCountBefore = await countRows(tables.stockTransfers);
    const attempts: [string, Partial<StockTransferCreateRequest>][] = [
      ["missing-dest-key-0001", { destinationProductId: "e6000000-0000-4000-8000-000000000099" }],
      ["inactive-dest-key-0001", { destinationProductId: PRODUCT_B_INACTIVE }],
      ["wrong-outlet-key-0001", { destinationProductId: PRODUCT_A }],
    ];

    for (const [key, overrides] of attempts) {
      const failure = await expectRejection(
        () =>
          transfers.createStockTransfer(
            db,
            ownerAtA,
            transferInput({ ...overrides, idempotencyKey: key }),
          ),
        "CONFLICT",
      );
      expect(failure.message).toMatch(/Produk tujuan/);
    }

    expect(await countRows(tables.products)).toBe(productCountBefore);
    expect(await countRows(tables.stockTransfers)).toBe(transferCountBefore);
  });

  it("blocks an inactive destination outlet but lets the Owner transfer out of an inactive source", async () => {
    const inactiveDestination = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          ownerAtA,
          transferInput({
            destinationOutletId: OUTLET_INACTIVE_SOURCE,
            destinationProductId: PRODUCT_INACTIVE_OUTLET,
            idempotencyKey: "inactive-destination-key-0001",
          }),
        ),
      "CONFLICT",
    );
    expect(inactiveDestination.message).toContain("nonaktif");

    const ownerTransfer = await transfers.createStockTransfer(
      db,
      ownerAtA,
      transferInput({
        sourceOutletId: OUTLET_INACTIVE_SOURCE,
        sourceProductId: PRODUCT_INACTIVE_OUTLET,
        quantity: 1,
        idempotencyKey: "inactive-source-owner-key-0001",
      }),
    );
    expect(ownerTransfer.source.outletName).toBe("Outlet Sumber Nonaktif");
    expect(await stockOf(OUTLET_INACTIVE_SOURCE, PRODUCT_INACTIVE_OUTLET)).toBe(3);

    const adminDenied = await expectRejection(
      () =>
        transfers.createStockTransfer(
          db,
          adminAtA,
          transferInput({
            sourceOutletId: OUTLET_INACTIVE_SOURCE,
            sourceProductId: PRODUCT_INACTIVE_OUTLET,
            quantity: 1,
            idempotencyKey: "inactive-source-admin-key-0001",
          }),
        ),
      "FORBIDDEN",
    );
    expect(adminDenied.message).toContain("outlet");
    const [adminAudit] = await db
      .select()
      .from(tables.auditLog)
      .where(
        and(
          eq(tables.auditLog.action, "rbac.cross_outlet_denied"),
          eq(tables.auditLog.actorId, ADMIN_ID),
          eq(tables.auditLog.entityId, OUTLET_INACTIVE_SOURCE),
        ),
      );
    expect(adminAudit).toBeDefined();
  });

  it("keeps both outlet ledgers linkable to the shared transfer document", async () => {
    const transfer = await transfers.createStockTransfer(
      db,
      ownerAtA,
      transferInput({
        sourceProductId: PRODUCT_NO_DEST,
        quantity: 1,
        idempotencyKey: "ledger-link-key-0001",
      }),
    );

    const sourceLedger = await inventory.listLedger(db, ownerAtA, {
      entryType: "TRANSFER_OUT",
      page: 1,
      pageSize: 100,
    });
    const destinationLedger = await inventory.listLedger(db, ownerAtB, {
      entryType: "TRANSFER_IN",
      page: 1,
      pageSize: 100,
    });

    const sourceEntry = sourceLedger.items.find(
      (entry) => entry.sourceId === transfer.id,
    );
    const destinationEntry = destinationLedger.items.find(
      (entry) => entry.sourceId === transfer.id,
    );
    expect(sourceEntry?.sourceRef).toBe(transfer.code);
    expect(destinationEntry?.sourceRef).toBe(transfer.code);
    expect(sourceEntry?.quantityDelta).toBe(-1);
    expect(destinationEntry?.quantityDelta).toBe(1);

    const detail = await transfers.getStockTransfer(db, ownerAtB, transfer.id);
    expect(detail.id).toBe(transfer.id);
    expect(detail.source.outletId).toBe(OUTLET_A);
    expect(detail.destination.outletId).toBe(OUTLET_B);

    await expectRejection(
      () => transfers.getStockTransfer(db, cashierAtA, transfer.id),
      "FORBIDDEN",
    );
  });

  it("serializes concurrent transfers so the source can never go negative", async () => {
    const input = transferInput({
      sourceProductId: PRODUCT_CONCURRENT,
      quantity: 3,
      idempotencyKey: "concurrent-a-key-0001",
    });
    const second = {
      ...input,
      idempotencyKey: "concurrent-b-key-0001",
    };

    const results = await Promise.allSettled([
      transfers.createStockTransfer(db, ownerAtA, input),
      transfers.createStockTransfer(db, ownerAtA, second),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason = (rejected[0] as PromiseRejectedResult).reason;
    expect(auth.isAuthError(reason)).toBe(true);
    if (auth.isAuthError(reason)) {
      expect(reason.code).toBe("CONFLICT");
      expect(reason.message).toContain("tidak mencukupi");
    }
    expect(await stockOf(OUTLET_A, PRODUCT_CONCURRENT)).toBe(2);
  });

  it("rolls back both ledger legs when the second insert fails", async () => {
    const transferCountBefore = await countRows(tables.stockTransfers);
    const ledgerCountBefore = await countRows(tables.stockLedger);
    const stockBefore = await stockOf(OUTLET_A, PRODUCT_RACE);

    await pool.query(`
      CREATE OR REPLACE FUNCTION public.p6_force_transfer_in_failure()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $function$
      BEGIN
        RAISE EXCEPTION 'forced transfer-in failure' USING ERRCODE = 'raise_exception';
      END
      $function$
    `);
    await pool.query(
      "DROP TRIGGER IF EXISTS p6_force_transfer_in_failure ON public.stock_ledger",
    );
    await pool.query(`
      CREATE TRIGGER p6_force_transfer_in_failure
        BEFORE INSERT ON public.stock_ledger
        FOR EACH ROW
        WHEN (NEW.entry_type = 'TRANSFER_IN')
        EXECUTE FUNCTION public.p6_force_transfer_in_failure()
    `);

    let failure: unknown = null;
    try {
      await transfers.createStockTransfer(
        db,
        ownerAtA,
        transferInput({
          sourceProductId: PRODUCT_RACE,
          quantity: 2,
          idempotencyKey: "atomic-failure-key-0001",
        }),
      );
    } catch (error) {
      failure = error;
    } finally {
      await pool.query(
        "DROP TRIGGER IF EXISTS p6_force_transfer_in_failure ON public.stock_ledger",
      );
      await pool.query(
        "DROP FUNCTION IF EXISTS public.p6_force_transfer_in_failure()",
      );
    }

    expect(failure).not.toBeNull();
    expect(errorChainMessage(failure)).toContain("forced transfer-in failure");
    expect(await countRows(tables.stockTransfers)).toBe(transferCountBefore);
    expect(await countRows(tables.stockLedger)).toBe(ledgerCountBefore);
    expect(await stockOf(OUTLET_A, PRODUCT_RACE)).toBe(stockBefore);
  });

  it("serializes a concurrent sale with a transfer so the source cannot go negative", async () => {
    const results = await Promise.allSettled([
      transfers.createStockTransfer(
        db,
        ownerAtA,
        transferInput({
          sourceProductId: PRODUCT_RACE,
          quantity: 3,
          idempotencyKey: "sale-race-transfer-key-0001",
        }),
      ),
      inventory.applyStockMovement(db, ownerAtA, {
        productId: PRODUCT_RACE,
        orderLineId: ORDER_LINE_RACE_ID,
        sourceId: ORDER_RACE_ID,
        entryType: "SALE_DECREMENT",
        quantity: 3,
        reason: "Uji balapan penjualan",
      }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const reason = (rejected[0] as PromiseRejectedResult).reason;
    expect(auth.isAuthError(reason)).toBe(true);
    if (auth.isAuthError(reason)) {
      expect(reason.code).toBe("CONFLICT");
      expect(reason.message).toContain("tidak mencukupi");
    }

    expect(await stockOf(OUTLET_A, PRODUCT_RACE)).toBe(2);
    const rows = await db
      .select()
      .from(tables.stockLedger)
      .where(eq(tables.stockLedger.productId, PRODUCT_RACE));
    expect(rows).toHaveLength(2);
    expect(
      rows.some(
        (row) =>
          row.entryType === "TRANSFER_OUT" ||
          row.entryType === "SALE_DECREMENT",
      ),
    ).toBe(true);
  });
});
