import { orderDetailSchema, orderListItemSchema } from "@workshop-pos/contracts";

import {
  cacheOrderDetail,
  cacheOrders,
  getCachedOrder,
  listCachedOrders,
  migrate,
} from "@/src/db/repository";
import { createNodeSqlDatabase } from "./helpers/node-sqlite";
import { TEST_OUTLET_ID } from "./helpers/fixtures";

/**
 * D1 regression (STATUS §7.44): opening an order detail wrote the detail-shaped
 * payload into the shared list row and marked it `detail=1`, so a later list
 * refresh could not repair it and `orderListItemSchema` silently dropped the
 * PAID order from Pesanan and Beranda. The detail payload must stay separate
 * from the list payload, a refresh must repair the list numbers, and the
 * offline detail must survive that refresh.
 */

const CACHED_AT = "2026-12-01T09:00:00.000Z";
const ORDER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORDER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LINE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CUSTOMER_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const VEHICLE_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PAYMENT_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

function listItem(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    orderNumber: `INV/${id.slice(0, 2).toUpperCase()}/000001`,
    kind: "SALE" as const,
    status: "PAID" as const,
    outletId: TEST_OUTLET_ID,
    outletName: "Outlet A",
    customerName: "Budi",
    vehiclePlate: "B1234XYZ",
    technicianName: null,
    lineCount: 1,
    total: "277500",
    paidTotal: "277500",
    balanceDue: "0",
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

function detailItem(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    orderNumber: `INV/${id.slice(0, 2).toUpperCase()}/000001`,
    kind: "SALE" as const,
    status: "PAID" as const,
    outletId: TEST_OUTLET_ID,
    outletName: "Outlet A",
    createdByName: "Dewi",
    customer: { id: CUSTOMER_ID, name: "Budi" },
    vehicle: { id: VEHICLE_ID, plate: "B1234XYZ", brand: "Honda", model: "Beat" },
    technician: null,
    odometer: null,
    notes: null,
    taxRate: 11,
    subtotal: "250000",
    discountTotal: "0",
    discountPercent: null,
    discountAmount: null,
    taxTotal: "27500",
    total: "277500",
    paidTotal: "277500",
    balanceDue: "0",
    changeTotal: "0",
    voidReason: null,
    voidedAt: null,
    completedAt: null,
    paidAt: "2026-12-01T08:05:00.000Z",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:05:00.000Z",
    lines: [
      {
        id: LINE_ID,
        lineType: "PRODUCT" as const,
        productId: "22222222-2222-4222-8222-222222222222",
        serviceId: null,
        description: "Kampas rem depan",
        quantity: 1,
        unitPrice: "250000",
        discountPercent: null,
        discountAmount: "0",
        taxAmount: "27500",
        lineTotal: "250000",
        technicianId: null,
        technicianName: null,
      },
    ],
    payments: [
      {
        id: PAYMENT_ID,
        method: "CASH" as const,
        amount: "277500",
        changeAmount: "0",
        referenceNote: null,
        receivedAt: "2026-12-01T08:05:00.000Z",
        createdByName: "Dewi",
      },
    ],
    refunds: [],
    timeline: [],
    permissions: {
      canEditLines: false,
      canEditHeader: false,
      canIssueEstimate: false,
      canApprove: false,
      canRevertEstimate: false,
      canStartWork: false,
      canComplete: false,
      canRecordPayment: false,
      canCorrectPayment: false,
      canVoid: true,
      canPrintReceipt: true,
      canPrintEstimate: false,
    },
    settings: {
      paperWidth: 58 as const,
      taxRate: 11,
      cashierDiscountCapPercent: 100,
      voidReasonMinLength: 10,
    },
    receiptAvailable: true,
    printCount: 0,
    ...overrides,
  };
}

function listIds(rows: readonly unknown[]): string[] {
  const ids: string[] = [];
  for (const row of rows) {
    if (typeof row === "object" && row !== null && "id" in row && typeof row.id === "string") {
      ids.push(row.id);
    }
  }
  return ids.sort();
}

describe("order detail cache isolation (D1)", () => {
  it("keeps a detail-cached PAID order in the list after a refresh and preserves the offline detail", async () => {
    const db = createNodeSqlDatabase();
    await migrate(db);
    const listA = listItem(ORDER_A);
    const listB = listItem(ORDER_B, {
      orderNumber: "INV/BB/000002",
      createdAt: "2026-12-01T08:02:00.000Z",
    });
    const detailA = detailItem(ORDER_A);

    expect(orderDetailSchema.safeParse(detailA).success).toBe(true);
    expect(orderListItemSchema.safeParse(detailA).success).toBe(false);

    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [
        { id: ORDER_A, payload: listA },
        { id: ORDER_B, payload: listB },
      ],
      CACHED_AT,
    );
    await cacheOrderDetail(db, TEST_OUTLET_ID, ORDER_A, detailA, "2026-12-01T09:01:00.000Z");

    const afterDetail = await listCachedOrders(db, TEST_OUTLET_ID);
    expect(listIds(afterDetail)).toEqual([ORDER_A, ORDER_B].sort());
    for (const row of afterDetail) {
      expect(orderListItemSchema.safeParse(row).success).toBe(true);
    }
    expect(await getCachedOrder(db, ORDER_A)).toEqual(detailA);

    // A list refresh must repair the list numbers without discarding the
    // detail payload that offline detail reading depends on.
    const refreshedA = listItem(ORDER_A, { total: "300000", paidTotal: "300000" });
    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [
        { id: ORDER_A, payload: refreshedA },
        { id: ORDER_B, payload: listB },
      ],
      "2026-12-01T09:02:00.000Z",
    );

    const afterRefresh = await listCachedOrders(db, TEST_OUTLET_ID);
    expect(listIds(afterRefresh)).toEqual([ORDER_A, ORDER_B].sort());
    const refreshed = afterRefresh
      .map((row) => orderListItemSchema.safeParse(row))
      .filter((result) => result.success)
      .map((result) => result.data);
    expect(refreshed).toHaveLength(2);
    expect(refreshed.find((order) => order.id === ORDER_A)?.total).toBe("300000");
    expect(refreshed.every((order) => order.status === "PAID")).toBe(true);
    expect(await getCachedOrder(db, ORDER_A)).toEqual(detailA);

    await db.close();
  });

  it("adds the detail column and repairs legacy detail-shaped rows on migrate", async () => {
    const db = createNodeSqlDatabase();
    // Start from the pre-D1 table shape so the PRAGMA + ALTER upgrade path is
    // exercised, not just the fresh-install CREATE TABLE.
    await db.exec(
      `CREATE TABLE cached_orders (
        id TEXT PRIMARY KEY,
        outlet_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        detail INTEGER NOT NULL DEFAULT 0,
        cached_at TEXT NOT NULL
      )`,
    );
    const detailA = detailItem(ORDER_A);
    await db.run(
      `INSERT INTO cached_orders (id, outlet_id, payload, detail, cached_at)
       VALUES (?, ?, ?, 1, ?)`,
      [ORDER_A, TEST_OUTLET_ID, JSON.stringify(detailA), CACHED_AT],
    );
    await db.run(
      `INSERT INTO cached_orders (id, outlet_id, payload, detail, cached_at)
       VALUES (?, ?, ?, 1, ?)`,
      [ORDER_B, TEST_OUTLET_ID, "{not-json", CACHED_AT],
    );

    // The next app start runs migrate again; it must project a list row and
    // keep the detail readable offline, while a malformed row becomes
    // list-only instead of being re-projected as a blank detail forever.
    await migrate(db);

    const rows = await listCachedOrders(db, TEST_OUTLET_ID);
    expect(listIds(rows)).toEqual([ORDER_A]);
    expect(orderListItemSchema.safeParse(rows[0]).success).toBe(true);
    expect(await getCachedOrder(db, ORDER_A)).toEqual(detailA);
    const malformed = await db.all<{ detail: number; detail_payload: string | null }>(
      "SELECT detail, detail_payload FROM cached_orders WHERE id = ?",
      [ORDER_B],
    );
    expect(malformed[0]).toEqual({ detail: 0, detail_payload: null });

    await db.close();
  });
});
