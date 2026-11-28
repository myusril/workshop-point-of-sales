import { cacheOrders, listCachedOrders, migrate } from "@/src/db/repository";
import { createNodeSqlDatabase } from "./helpers/node-sqlite";
import { TEST_OUTLET_ID } from "./helpers/fixtures";

/**
 * Regression for STATUS §7.26: every row written by one cache refresh shares
 * `cached_at`, so ordering must use the payload `createdAt` (newest first),
 * with a deterministic tiebreaker, and apply the limit after sorting.
 */

const CACHED_AT = "2026-11-29T09:00:00.000Z";

function cachedOrder(id: string, createdAt: string) {
  return { id, payload: { id, orderNumber: id, createdAt } };
}

function ids(rows: readonly unknown[]): string[] {
  const result: string[] = [];
  for (const row of rows) {
    if (typeof row === "object" && row !== null && "id" in row && typeof row.id === "string") {
      result.push(row.id);
    }
  }
  return result;
}

describe("cached server order ordering", () => {
  it("returns the newest createdAt first when one refresh shares cached_at", async () => {
    const db = createNodeSqlDatabase();
    await migrate(db);
    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [
        cachedOrder("order-1", "2026-11-29T08:00:00.000Z"),
        cachedOrder("order-2", "2026-11-29T08:01:00.000Z"),
        cachedOrder("order-3", "2026-11-29T08:02:00.000Z"),
        cachedOrder("order-4", "2026-11-29T08:03:00.000Z"),
      ],
      CACHED_AT,
    );

    expect(ids(await listCachedOrders(db, TEST_OUTLET_ID))).toEqual([
      "order-4",
      "order-3",
      "order-2",
      "order-1",
    ]);
    await db.close();
  });

  it("applies the limit after ordering, keeping the newest rows", async () => {
    const db = createNodeSqlDatabase();
    await migrate(db);
    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [
        cachedOrder("order-2", "2026-11-29T08:01:00.000Z"),
        cachedOrder("order-1", "2026-11-29T08:00:00.000Z"),
        cachedOrder("order-4", "2026-11-29T08:03:00.000Z"),
        cachedOrder("order-3", "2026-11-29T08:02:00.000Z"),
      ],
      CACHED_AT,
    );

    expect(ids(await listCachedOrders(db, TEST_OUTLET_ID, 2))).toEqual([
      "order-4",
      "order-3",
    ]);
    await db.close();
  });

  it("orders equal createdAt deterministically regardless of insertion order", async () => {
    async function cachedIds(insertionOrder: readonly string[]): Promise<string[]> {
      const db = createNodeSqlDatabase();
      await migrate(db);
      await cacheOrders(
        db,
        TEST_OUTLET_ID,
        insertionOrder.map((id) => cachedOrder(id, "2026-11-29T08:00:00.000Z")),
        CACHED_AT,
      );
      const firstRead = ids(await listCachedOrders(db, TEST_OUTLET_ID));
      const secondRead = ids(await listCachedOrders(db, TEST_OUTLET_ID));
      await db.close();
      expect(secondRead).toEqual(firstRead);
      return firstRead;
    }

    const forward = await cachedIds(["order-a", "order-b"]);
    const reverse = await cachedIds(["order-b", "order-a"]);

    expect(reverse).toEqual(forward);
    expect([...forward].sort()).toEqual(["order-a", "order-b"]);
  });

  it("keeps the empty and single-row states unchanged", async () => {
    const db = createNodeSqlDatabase();
    await migrate(db);

    expect(await listCachedOrders(db, TEST_OUTLET_ID)).toEqual([]);

    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [cachedOrder("order-1", "2026-11-29T08:00:00.000Z")],
      CACHED_AT,
    );
    expect(ids(await listCachedOrders(db, TEST_OUTLET_ID))).toEqual(["order-1"]);
    await db.close();
  });

  it("keeps valid rows readable when a legacy payload is malformed", async () => {
    const db = createNodeSqlDatabase();
    await migrate(db);
    await cacheOrders(
      db,
      TEST_OUTLET_ID,
      [cachedOrder("order-1", "2026-11-29T08:00:00.000Z")],
      CACHED_AT,
    );
    await db.run(
      `INSERT INTO cached_orders (id, outlet_id, payload, detail, cached_at)
       VALUES (?, ?, ?, 0, ?)`,
      ["order-broken", TEST_OUTLET_ID, "{not-json", CACHED_AT],
    );

    const rows = await listCachedOrders(db, TEST_OUTLET_ID);
    expect(rows).toHaveLength(2);
    expect(ids(rows)).toEqual(["order-1"]);
    await db.close();
  });
});
