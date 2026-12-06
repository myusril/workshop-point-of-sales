import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  partListResponseSchema,
  partResponseSchema,
  restrictedPartListResponseSchema,
  restrictedPartResponseSchema,
  stockAdjustmentResponseSchema,
  stockListResponseSchema,
  stockMovementListResponseSchema,
  type Part,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, inventoryStock, stockMovements } from "@/server/db/schema";
import { GET as listPartsRoute, POST as createPartRoute } from "@/app/api/v1/parts/route";
import { GET as getPartRoute, PATCH as updatePartRoute } from "@/app/api/v1/parts/[id]/route";
import { GET as listStockRoute } from "@/app/api/v1/outlets/[id]/stock/route";
import { GET as listMovementsRoute } from "@/app/api/v1/outlets/[id]/stock/[partId]/movements/route";
import { POST as adjustStockRoute } from "@/app/api/v1/outlets/[id]/stock/adjustments/route";
import { request, routeContext, seedTwoOutlets, type Fixture } from "./wp2-fixtures";

let fixture: Fixture;
let partA: Part;
let partB: Part;

beforeAll(async () => {
  fixture = await seedTwoOutlets();
});

afterAll(async () => {
  await closeDb();
});

async function error(response: Response): Promise<{ code: string; details: unknown }> {
  const parsed = apiErrorSchema.parse(await response.json()).error;
  return { code: parsed.code, details: parsed.details };
}

describe("WP2 parts catalogue", () => {
  it("keeps mutations owner-only, normalizes SKUs, and restricts mechanic financials", async () => {
    const created = await createPartRoute(
      request("/api/v1/parts", {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          sku: " oli-01 ",
          name: "Oli Mesin 1L",
          unit: "botol",
          costPrice: "65000.00",
          sellingPrice: "95000.00",
        },
      }),
    );
    expect(created.status).toBe(201);
    partA = partResponseSchema.parse(await created.json()).data;
    expect(partA.sku).toBe("OLI-01");

    const duplicate = await createPartRoute(
      request("/api/v1/parts", {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          sku: "OLI-01",
          name: "Duplicate",
          unit: "pcs",
          costPrice: "1.00",
          sellingPrice: "2.00",
        },
      }),
    );
    expect(duplicate.status).toBe(409);
    const duplicateError = await error(duplicate);
    expect(duplicateError.code).toBe("PART_SKU_TAKEN");
    expect(duplicateError.details).toEqual({ partId: partA.id });

    const adminCreate = await createPartRoute(
      request("/api/v1/parts", {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: {
          sku: "FLT-01",
          name: "Filter",
          unit: "pcs",
          costPrice: "1.00",
          sellingPrice: "2.00",
        },
      }),
    );
    expect(adminCreate.status).toBe(403);
    expect((await error(adminCreate)).code).toBe("PARTS_WRITE_OWNER_ONLY");

    const second = await createPartRoute(
      request("/api/v1/parts", {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          sku: "BRK-01",
          name: "Kampas Rem",
          unit: "set",
          costPrice: "300000.00",
          sellingPrice: "450000.00",
        },
      }),
    );
    partB = partResponseSchema.parse(await second.json()).data;

    const cashierList = await listPartsRoute(
      request("/api/v1/parts", { cookie: fixture.cookies.desk }),
    );
    expect(partListResponseSchema.parse(await cashierList.json()).data).toHaveLength(2);

    const mechanicList = await listPartsRoute(
      request("/api/v1/parts", { cookie: fixture.cookies.mechanic }),
    );
    const restricted = restrictedPartListResponseSchema.parse(await mechanicList.json());
    expect(restricted.data[0]).not.toHaveProperty("costPrice");
    expect(restricted.data[0]).not.toHaveProperty("sellingPrice");

    const mechanicDetail = await getPartRoute(
      request(`/api/v1/parts/${partA.id}`, { cookie: fixture.cookies.mechanic }),
      routeContext({ id: partA.id }),
    );
    expect(restrictedPartResponseSchema.parse(await mechanicDetail.json()).data.sku).toBe("OLI-01");

    const updated = await updatePartRoute(
      request(`/api/v1/parts/${partA.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.owner,
        body: { sellingPrice: "99000.00", name: "Oli Mesin 1 Liter" },
      }),
      routeContext({ id: partA.id }),
    );
    expect(updated.status).toBe(200);
    expect(partResponseSchema.parse(await updated.json()).data.sellingPrice).toBe("99000.00");

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.action, "part.update"), eq(auditEvents.entityId, partA.id)))
      .limit(1);
    expect(audit?.metadata).toMatchObject({
      sku: "OLI-01",
      changedFields: ["name", "sellingPrice"],
      priceChanges: { sellingPrice: { from: "95000.00", to: "99000.00" } },
    });

    const deactivate = await updatePartRoute(
      request(`/api/v1/parts/${partB.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.owner,
        body: { isActive: false },
      }),
      routeContext({ id: partB.id }),
    );
    expect(deactivate.status).toBe(200);
    expect(partResponseSchema.parse(await deactivate.json()).data.isActive).toBe(false);

    const defaultList = await listPartsRoute(
      request("/api/v1/parts", { cookie: fixture.cookies.owner }),
    );
    expect(
      partListResponseSchema.parse(await defaultList.json()).data.map((row) => row.id),
    ).toEqual([partA.id]);

    const inactiveList = await listPartsRoute(
      request("/api/v1/parts?includeInactive=true", { cookie: fixture.cookies.owner }),
    );
    expect(partListResponseSchema.parse(await inactiveList.json()).data).toHaveLength(2);

    const invalidMoney = await createPartRoute(
      request("/api/v1/parts", {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          sku: "BAD-01",
          name: "Bad",
          unit: "pcs",
          costPrice: "1,000",
          sellingPrice: "2.00",
        },
      }),
    );
    expect(invalidMoney.status).toBe(422);
  });
});

describe("WP2 per-outlet stock", () => {
  it("lists every active part with outlet stock, including zero-stock parts", async () => {
    const list = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(list.status).toBe(200);
    const rows = stockListResponseSchema.parse(await list.json()).data;
    expect(rows.map((row) => row.part.sku)).toEqual(["OLI-01"]);
    expect(rows[0]).toMatchObject({
      quantityOnHand: "0",
      minimumQuantity: "0",
      lowStock: false,
    });

    const lowBefore = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock?lowStock=true`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(stockListResponseSchema.parse(await lowBefore.json()).data).toHaveLength(0);

    await getDb().insert(inventoryStock).values({
      outletId: fixture.outletAId,
      partId: partA.id,
      quantityOnHand: "2",
      minimumQuantity: "5",
    });
    await getDb().insert(stockMovements).values({
      outletId: fixture.outletAId,
      partId: partA.id,
      type: "opening",
      quantityDelta: "2",
      unitCost: "65000.00",
      note: "Saldo awal uji",
      createdBy: fixture.ownerId,
    });

    const lowAfter = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock?lowStock=true`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const lowRows = stockListResponseSchema.parse(await lowAfter.json()).data;
    expect(lowRows).toHaveLength(1);
    expect(lowRows[0]).toMatchObject({
      quantityOnHand: "2.000",
      minimumQuantity: "5.000",
      lowStock: true,
    });

    const outletB = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/stock`, { cookie: fixture.cookies.owner }),
      routeContext({ id: fixture.outletBId }),
    );
    const outletBRows = stockListResponseSchema.parse(await outletB.json()).data;
    expect(outletBRows[0]).toMatchObject({ quantityOnHand: "0", minimumQuantity: "0" });

    const crossOutlet = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/stock`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossOutlet.status).toBe(404);

    const mechanicRead = await listStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicRead.status).toBe(403);
    expect((await error(mechanicRead)).code).toBe("STOCK_READ_FORBIDDEN");
  });

  it("adjusts stock atomically with ledger reconciliation and rejects negative on-hand", async () => {
    const cashierAdjust = await adjustStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: {
          partId: partA.id,
          quantityDelta: "1",
          unitCost: "65000.00",
          reason: "Koreksi stok opname",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(cashierAdjust.status).toBe(403);
    expect((await error(cashierAdjust)).code).toBe("STOCK_WRITE_FORBIDDEN");

    const first = await adjustStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          partId: partA.id,
          quantityDelta: "5",
          unitCost: "65000.00",
          reason: "Koreksi stok opname",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(first.status).toBe(201);
    expect(stockAdjustmentResponseSchema.parse(await first.json()).data.quantityOnHand).toBe("7");

    const second = await adjustStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: {
          partId: partA.id,
          quantityDelta: "-7.000",
          unitCost: "65000.00",
          reason: "Penyesuaian akhir shift",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(second.status).toBe(201);
    expect(stockAdjustmentResponseSchema.parse(await second.json()).data.quantityOnHand).toBe("0");

    const [beforeNegative] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(stockMovements)
      .where(
        and(eq(stockMovements.outletId, fixture.outletAId), eq(stockMovements.partId, partA.id)),
      );

    const negative = await adjustStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          partId: partA.id,
          quantityDelta: "-1",
          unitCost: "65000.00",
          reason: "Tidak boleh negatif",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(negative.status).toBe(409);
    const negativeError = await error(negative);
    expect(negativeError.code).toBe("STOCK_INSUFFICIENT");
    expect(negativeError.details).toMatchObject({
      partId: partA.id,
      requested: "-1",
      available: "0",
    });

    const [afterNegative] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(stockMovements)
      .where(
        and(eq(stockMovements.outletId, fixture.outletAId), eq(stockMovements.partId, partA.id)),
      );
    expect(afterNegative?.count).toBe(beforeNegative?.count);

    const createsRow = await adjustStockRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: {
          partId: partB.id,
          quantityDelta: "3",
          unitCost: "300000.00",
          reason: "Stok awal rak baru",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(createsRow.status).toBe(201);
    expect(stockAdjustmentResponseSchema.parse(await createsRow.json()).data.quantityOnHand).toBe(
      "3",
    );

    const reconciliation = await getDb().execute(sql`
      SELECT s.part_id, s.quantity_on_hand, COALESCE(SUM(m.quantity_delta), 0) AS ledger
      FROM inventory_stock s
      LEFT JOIN stock_movements m
        ON m.outlet_id = s.outlet_id AND m.part_id = s.part_id
      WHERE s.outlet_id = ${fixture.outletAId}
      GROUP BY s.part_id, s.quantity_on_hand
    `);
    for (const row of reconciliation.rows as { quantity_on_hand: string; ledger: string }[]) {
      expect(Number(row.ledger)).toBe(Number(row.quantity_on_hand));
    }

    const movements = await listMovementsRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/stock/${partA.id}/movements?limit=1`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId, partId: partA.id }),
    );
    expect(movements.status).toBe(200);
    const movementPage = stockMovementListResponseSchema.parse(await movements.json());
    expect(movementPage.data).toHaveLength(1);
    expect(movementPage.nextCursor).toBeTruthy();
    expect(movementPage.data[0]).toMatchObject({
      type: "adjustment",
      quantityDelta: "-7.000",
      note: "Penyesuaian akhir shift",
      referenceType: null,
    });

    const movementAudit = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.action, "stock.adjustment"));
    const serialized = JSON.stringify(movementAudit);
    expect(serialized).not.toContain("Koreksi stok opname");
    expect(serialized).not.toContain("Penyesuaian akhir shift");
    expect(movementAudit.length).toBeGreaterThanOrEqual(3);
  });
});
