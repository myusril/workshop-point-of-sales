import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  auditLog,
  businesses,
  outlets,
  products,
  stockLedger,
  stockTransfers,
  user,
} from "../src/schema/index.ts";
import {
  closeTestDatabase,
  expectDatabaseError,
  prepareTestDatabase,
  type TestDatabase,
  type TestDatabaseHandle,
} from "./helpers.ts";

/**
 * P6 DB invariants for the manual transfer document and its ledger legs.
 *
 * The service tests live in the web workspace; this file proves the database
 * still refuses a bad document when the service is bypassed: positive
 * quantity, distinct outlets, reason/idempotency/hash shape, business and
 * outlet ownership, active destination, paired ledger leg shape, append-only
 * immutability, and the scoped idempotency key.
 */

const BUSINESS_ID = "d6000000-0000-4000-8000-000000000001";
const OTHER_BUSINESS_ID = "d6000000-0000-4000-8000-000000000002";
const OUTLET_SOURCE_ID = "d6000000-0000-4000-8000-000000000010";
const OUTLET_DESTINATION_ID = "d6000000-0000-4000-8000-000000000011";
const OUTLET_INACTIVE_ID = "d6000000-0000-4000-8000-000000000012";
const OUTLET_OTHER_BUSINESS_ID = "d6000000-0000-4000-8000-000000000013";

const OWNER_ID = "p6_owner";
const ADMIN_ID = "p6_admin";

const PRODUCT_SOURCE_ID = "d6000000-0000-4000-8000-000000000020";
const PRODUCT_DESTINATION_ID = "d6000000-0000-4000-8000-000000000021";
const PRODUCT_INACTIVE_ID = "d6000000-0000-4000-8000-000000000022";
const PRODUCT_OTHER_OUTLET_ID = "d6000000-0000-4000-8000-000000000023";
const PRODUCT_DELETED_ID = "d6000000-0000-4000-8000-000000000024";

const HASH = "a".repeat(64);

let handle: TestDatabaseHandle;
let db: TestDatabase;

interface TransferOverrides {
  businessId?: string;
  code?: string;
  sourceOutletId?: string;
  destinationOutletId?: string;
  sourceProductId?: string;
  destinationProductId?: string;
  quantity?: number;
  reason?: string;
  reference?: string | null;
  idempotencyKey?: string;
  requestHash?: string;
  createdBy?: string;
}

let fixtureSequence = 0;

function transferValues(overrides: TransferOverrides = {}) {
  return {
    businessId: BUSINESS_ID,
    code: "TRF-TEST0001",
    sourceOutletId: OUTLET_SOURCE_ID,
    destinationOutletId: OUTLET_DESTINATION_ID,
    sourceProductId: PRODUCT_SOURCE_ID,
    destinationProductId: PRODUCT_DESTINATION_ID,
    quantity: 3,
    reason: "Pindah stok ke cabang",
    reference: null,
    idempotencyKey: `transfer-key-${++fixtureSequence}`,
    requestHash: HASH,
    createdBy: OWNER_ID,
    ...overrides,
  };
}

async function insertTransfer(overrides: TransferOverrides = {}) {
  const [row] = await db
    .insert(stockTransfers)
    .values(transferValues(overrides))
    .returning();
  if (!row) throw new Error("transfer insert returned no row");
  return row;
}

async function insertLedgerLeg(
  transferId: string,
  entryType: "TRANSFER_OUT" | "TRANSFER_IN",
  overrides: Partial<typeof stockLedger.$inferInsert> = {},
) {
  const outbound = entryType === "TRANSFER_OUT";
  const [row] = await db
    .insert(stockLedger)
    .values({
      businessId: BUSINESS_ID,
      outletId: outbound ? OUTLET_SOURCE_ID : OUTLET_DESTINATION_ID,
      productId: outbound ? PRODUCT_SOURCE_ID : PRODUCT_DESTINATION_ID,
      entryType,
      quantityBefore: 10,
      quantityAfter: outbound ? 7 : 13,
      override: false,
      reason: "Pindah stok ke cabang",
      sourceType: "TRANSFER",
      sourceId: transferId,
      sourceRef: "TRF-TEST0001",
      orderLineId: null,
      createdBy: OWNER_ID,
      ...overrides,
    })
    .returning();
  if (!row) throw new Error("ledger insert returned no row");
  return row;
}

beforeAll(async () => {
  handle = await prepareTestDatabase();
  db = handle.db;

  await db.insert(businesses).values([
    { id: BUSINESS_ID, name: "Bengkel Uji Transfer" },
    { id: OTHER_BUSINESS_ID, name: "Bengkel Lain" },
  ]);
  await db.insert(outlets).values([
    { id: OUTLET_SOURCE_ID, businessId: BUSINESS_ID, name: "Outlet Sumber" },
    {
      id: OUTLET_DESTINATION_ID,
      businessId: BUSINESS_ID,
      name: "Outlet Tujuan",
    },
    {
      id: OUTLET_INACTIVE_ID,
      businessId: BUSINESS_ID,
      name: "Outlet Nonaktif",
      isActive: false,
    },
    {
      id: OUTLET_OTHER_BUSINESS_ID,
      businessId: OTHER_BUSINESS_ID,
      name: "Outlet Bisnis Lain",
    },
  ]);
  await db.insert(user).values([
    {
      id: OWNER_ID,
      name: "Rina Uji",
      email: "owner.p6.db@example.com",
      businessId: BUSINESS_ID,
      role: "OWNER",
      phone: "081200006001",
    },
    {
      id: ADMIN_ID,
      name: "Andi Uji",
      email: "admin.p6.db@example.com",
      businessId: BUSINESS_ID,
      role: "ADMIN",
      phone: "081200006002",
    },
  ]);
  await db.insert(products).values([
    {
      id: PRODUCT_SOURCE_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_SOURCE_ID,
      sku: "SRC-001",
      name: "Kampas Rem Sumber",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_DESTINATION_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_DESTINATION_ID,
      sku: "DST-001",
      name: "Kampas Rem Tujuan",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_INACTIVE_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_DESTINATION_ID,
      sku: "DST-OFF",
      name: "Produk Tujuan Nonaktif",
      cost: 10000n,
      price: 15000n,
      isActive: false,
    },
    {
      id: PRODUCT_OTHER_OUTLET_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_INACTIVE_ID,
      sku: "OFF-001",
      name: "Produk Outlet Nonaktif",
      cost: 10000n,
      price: 15000n,
    },
    {
      id: PRODUCT_DELETED_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_DESTINATION_ID,
      sku: "DEL-001",
      name: "Produk Terhapus",
      cost: 10000n,
      price: 15000n,
      isActive: false,
      deletedAt: new Date(),
    },
  ]);
});

afterAll(async () => {
  await closeTestDatabase(handle);
});

describe("stock_transfers constraints", () => {
  it("accepts one document with two ledger legs sharing the transfer reference", async () => {
    const transfer = await insertTransfer();
    const out = await insertLedgerLeg(transfer.id, "TRANSFER_OUT");
    const within = await insertLedgerLeg(transfer.id, "TRANSFER_IN");

    expect(out.quantityAfter).toBe(7);
    expect(within.quantityAfter).toBe(13);

    const legs = await db
      .select()
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.sourceType, "TRANSFER"),
          eq(stockLedger.sourceId, transfer.id),
        ),
      );
    expect(legs).toHaveLength(2);
    expect(new Set(legs.map((leg) => leg.sourceRef))).toEqual(
      new Set([transfer.code]),
    );
    expect(legs.map((leg) => leg.entryType).sort()).toEqual([
      "TRANSFER_IN",
      "TRANSFER_OUT",
    ]);
  });

  it("rejects a non-positive quantity, equal outlets, short reason, bad hash, and short key", async () => {
    const cases: [TransferOverrides, string][] = [
      [{ quantity: 0 }, "stock_transfers_quantity_positive"],
      [
        {
          destinationOutletId: OUTLET_SOURCE_ID,
          destinationProductId: PRODUCT_SOURCE_ID,
        },
        "stock_transfers_outlets_differ",
      ],
      [{ reason: "  x  " }, "stock_transfers_reason_length"],
      [{ requestHash: "not-a-hash" }, "stock_transfers_request_hash_sha256_hex"],
      [{ idempotencyKey: "short" }, "stock_transfers_idempotency_key_length"],
    ];

    for (const [overrides, constraint] of cases) {
      const failure = await expectDatabaseError(() =>
        insertTransfer({ code: `TRF-${constraint}`, ...overrides }),
      );
      expect(failure.code, constraint).toBe("23514");
      expect(failure.message).toContain(constraint);
    }
  });

  it("rejects outlets or products outside the transfer business and an inactive destination", async () => {
    const failures = [
      await expectDatabaseError(() =>
        insertTransfer({
          code: "TRF-TRIGGER1",
          sourceOutletId: OUTLET_OTHER_BUSINESS_ID,
        }),
      ),
      await expectDatabaseError(() =>
        insertTransfer({
          code: "TRF-TRIGGER2",
          destinationOutletId: OUTLET_INACTIVE_ID,
          destinationProductId: PRODUCT_OTHER_OUTLET_ID,
        }),
      ),
      await expectDatabaseError(() =>
        insertTransfer({
          code: "TRF-TRIGGER3",
          sourceProductId: PRODUCT_DESTINATION_ID,
        }),
      ),
      await expectDatabaseError(() =>
        insertTransfer({
          code: "TRF-TRIGGER4",
          destinationProductId: PRODUCT_INACTIVE_ID,
        }),
      ),
      await expectDatabaseError(() =>
        insertTransfer({
          code: "TRF-TRIGGER5",
          destinationProductId: PRODUCT_DELETED_ID,
        }),
      ),
    ];

    for (const failure of failures) {
      expect(failure.code).toBe("P0001");
      expect(failure.message).toContain("stock transfer");
    }
  });

  it("scopes the idempotency key to business + source outlet + actor", async () => {
    const first = await insertTransfer({ code: "TRF-IDEM1" });

    const duplicate = await expectDatabaseError(() =>
      insertTransfer({ code: "TRF-IDEM2", idempotencyKey: first.idempotencyKey }),
    );
    expect(duplicate.code).toBe("23505");
    expect(duplicate.message).toContain(
      "stock_transfers_business_source_actor_key_unique",
    );

    const otherActor = await insertTransfer({
      code: "TRF-IDEM3",
      idempotencyKey: first.idempotencyKey,
      createdBy: ADMIN_ID,
    });
    expect(otherActor.id).not.toBe(first.id);

    const otherOutlet = await insertTransfer({
      code: "TRF-IDEM4",
      idempotencyKey: first.idempotencyKey,
      sourceOutletId: OUTLET_DESTINATION_ID,
      sourceProductId: PRODUCT_DESTINATION_ID,
      destinationOutletId: OUTLET_SOURCE_ID,
      destinationProductId: PRODUCT_SOURCE_ID,
    });
    expect(otherOutlet.id).not.toBe(first.id);
  });

  it("rejects a transfer leg without the transfer source, with an order line, with an override, or in the wrong direction", async () => {
    const transfer = await insertTransfer({ code: "TRF-LEGCHECK" });
    const invalid: Partial<typeof stockLedger.$inferInsert>[] = [
      { sourceType: "ADJUSTMENT" },
      { sourceId: null },
      { orderLineId: "00000000-0000-4000-8000-000000000099" },
      { override: true, reason: "Paksa" },
      { quantityBefore: 10, quantityAfter: 13 },
    ];

    for (const overrides of invalid) {
      const failure = await expectDatabaseError(() =>
        insertLedgerLeg(transfer.id, "TRANSFER_OUT", overrides),
      );
      expect(failure.code).toBe("23514");
    }

    const inboundWrongDirection = await expectDatabaseError(() =>
      insertLedgerLeg(transfer.id, "TRANSFER_IN", {
        quantityBefore: 10,
        quantityAfter: 7,
      }),
    );
    expect(inboundWrongDirection.code).toBe("23514");
    expect(inboundWrongDirection.message).toContain(
      "stock_ledger_transfer_direction",
    );
  });

  it("keeps stock_transfers and its ledger rows append-only", async () => {
    const transfer = await insertTransfer({ code: "TRF-APPEND" });
    await insertLedgerLeg(transfer.id, "TRANSFER_OUT");
    await insertLedgerLeg(transfer.id, "TRANSFER_IN");

    const update = await expectDatabaseError(() =>
      db
        .update(stockTransfers)
        .set({ reason: "Diubah" })
        .where(eq(stockTransfers.id, transfer.id)),
    );
    expect(update.message).toContain("append-only");

    const remove = await expectDatabaseError(() =>
      db.delete(stockTransfers).where(eq(stockTransfers.id, transfer.id)),
    );
    expect(remove.message).toContain("append-only");

    const auditRows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.businessId, BUSINESS_ID));
    expect(auditRows.length).toBe(0);
  });
});
