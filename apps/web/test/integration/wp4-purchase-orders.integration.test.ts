import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  purchaseOrderListResponseSchema,
  purchaseOrderResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import {
  auditEvents,
  documentSequences,
  purchaseOrderLines,
  purchaseOrders,
} from "@/server/db/schema";
import {
  GET as listPurchaseOrdersRoute,
  POST as createPurchaseOrderRoute,
} from "@/app/api/v1/outlets/[id]/purchase-orders/route";
import { GET as getPurchaseOrderRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/[purchaseOrderId]/route";
import { routeContext } from "./wp2-fixtures";
import { seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

function poBody(overrides: Record<string, unknown> = {}) {
  return {
    supplierId: fixture.supplierAId,
    notes: "Restock bulan ini",
    lines: [
      { partId: fixture.partOilId, quantityOrdered: "4.000", unitCost: "65000.00" },
      { partId: fixture.partFilterId, quantityOrdered: "6.000", unitCost: "35000.00" },
    ],
    ...overrides,
  };
}

async function createPo(
  body: Record<string, unknown> = poBody(),
  options: { cookie?: string; outletId?: string } = {},
) {
  const outletId = options.outletId ?? fixture.outletAId;
  return createPurchaseOrderRoute(
    wp4Request(`/api/v1/outlets/${outletId}/purchase-orders`, {
      method: "POST",
      cookie: options.cookie ?? fixture.cookies.owner,
      body,
    }),
    routeContext({ id: outletId }),
  );
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422, 500]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

describe("WP4 purchase orders", () => {
  it("creates a final PO with exact line totals, server numbering, and safe audit", async () => {
    const response = await createPo();
    expect(response.status).toBe(201);
    const po = purchaseOrderResponseSchema.parse(await response.json()).data;
    expect(po.poNumber).toMatch(/^PO\/\d{6}\/0001$/);
    expect(po.status).toBe("ordered");
    expect(po.total).toBe("470000.00");
    expect(po.lineCount).toBe(2);
    expect(po.receivedLineCount).toBe(0);
    expect(po.lines.map((line) => line.part.sku)).toEqual(["WP4-FLT", "WP4-OIL"]);
    expect(po.lines.map((line) => line.lineTotal)).toEqual(["210000.00", "260000.00"]);
    expect(po.lines.every((line) => line.remaining === line.quantityOrdered)).toBe(true);
    expect(po.createdBy.name).toBe("Test Owner");

    const detail = await getPurchaseOrderRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders/${po.id}`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, purchaseOrderId: po.id }),
    );
    expect(detail.status).toBe(200);
    expect(purchaseOrderResponseSchema.parse(await detail.json()).data.id).toBe(po.id);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.action, "purchase_order.create"), eq(auditEvents.entityId, po.id)));
    expect(audit?.metadata).toEqual({
      purchaseOrderId: po.id,
      poNumber: po.poNumber,
      supplierId: fixture.supplierAId,
      lineCount: 2,
      total: "470000.00",
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain("Restock bulan ini");
  });

  it("validates supplier, parts, duplicates, and numeric bounds before writing", async () => {
    const inactiveSupplier = await createPo(poBody({ supplierId: fixture.supplierInactiveAId }));
    expect(inactiveSupplier.status).toBe(409);
    expect(await errorBody(inactiveSupplier)).toEqual(
      expect.objectContaining({ code: "SUPPLIER_INACTIVE" }),
    );

    const crossOutletSupplier = await createPo(poBody({ supplierId: fixture.supplierBId }));
    expect(crossOutletSupplier.status).toBe(404);
    expect((await errorBody(crossOutletSupplier)).code).toBe("SUPPLIER_NOT_FOUND");

    const inactivePart = await createPo(
      poBody({
        lines: [{ partId: fixture.partInactiveId, quantityOrdered: "1.000", unitCost: "100.00" }],
      }),
    );
    expect(inactivePart.status).toBe(422);
    const inactiveError = await errorBody(inactivePart);
    expect(inactiveError.code).toBe("PART_INACTIVE");
    expect(inactiveError.details).toEqual({ partId: fixture.partInactiveId });

    const missingPart = await createPo(
      poBody({
        lines: [
          {
            partId: "00000000-0000-4000-8000-000000000099",
            quantityOrdered: "1.000",
            unitCost: "100.00",
          },
        ],
      }),
    );
    expect(missingPart.status).toBe(404);
    expect((await errorBody(missingPart)).code).toBe("PART_NOT_FOUND");

    const duplicate = await createPo(
      poBody({
        lines: [
          { partId: fixture.partOilId, quantityOrdered: "1.000", unitCost: "100.00" },
          { partId: fixture.partOilId, quantityOrdered: "2.000", unitCost: "100.00" },
        ],
      }),
    );
    expect(duplicate.status).toBe(422);
    expect((await errorBody(duplicate)).code).toBe("VALIDATION_FAILED");

    const overflow = await createPo(
      poBody({
        lines: [
          {
            partId: fixture.partOilId,
            quantityOrdered: "99999999999.999",
            unitCost: "999999999999.99",
          },
        ],
      }),
    );
    expect(overflow.status).toBe(422);
    expect((await errorBody(overflow)).code).toBe("VALIDATION_FAILED");

    const zeroCost = await createPo(
      poBody({
        lines: [{ partId: fixture.partOilId, quantityOrdered: "3.000", unitCost: "0.00" }],
      }),
    );
    expect(zeroCost.status).toBe(201);
    expect(purchaseOrderResponseSchema.parse(await zeroCost.json()).data.total).toBe("0.00");

    const [count] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.outletId, fixture.outletAId));
    expect(count?.count).toBe(1);
  });

  it("issues twenty unique committed PO numbers under concurrency", async () => {
    const responses = await Promise.all(Array.from({ length: 20 }, () => createPo()));
    const numbers: string[] = [];
    for (const response of responses) {
      expect(response.status).toBe(201);
      numbers.push(purchaseOrderResponseSchema.parse(await response.json()).data.poNumber);
    }
    expect(new Set(numbers).size).toBe(20);
    expect(numbers.every((number) => /^PO\/\d{6}\/\d{4}$/.test(number))).toBe(true);
    const [sequence] = await getDb()
      .select({ lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, fixture.outletAId),
          eq(documentSequences.docType, "purchase_order"),
        ),
      );
    expect(sequence?.lastNumber).toBe(20);
    const [row] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.outletId, fixture.outletAId));
    expect(row?.count).toBe(20);
  });

  it("rolls back the sequence and line inserts together on failure", async () => {
    const first = await createPo();
    expect(first.status).toBe(201);
    const firstPo = purchaseOrderResponseSchema.parse(await first.json()).data;

    await getDb().execute(
      sql.raw(`
        CREATE OR REPLACE FUNCTION wp4_force_po_line_failure() RETURNS trigger AS $$
        BEGIN
          IF NEW.part_id = '${fixture.partFilterId}'::uuid THEN
            RAISE EXCEPTION 'forced line failure';
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS wp4_force_po_line_failure ON purchase_order_lines;
        CREATE TRIGGER wp4_force_po_line_failure
          BEFORE INSERT ON purchase_order_lines
          FOR EACH ROW EXECUTE FUNCTION wp4_force_po_line_failure();
      `),
    );
    try {
      const failed = await createPo(
        poBody({
          lines: [
            { partId: fixture.partOilId, quantityOrdered: "1.000", unitCost: "100.00" },
            { partId: fixture.partFilterId, quantityOrdered: "1.000", unitCost: "200.00" },
          ],
        }),
      );
      expect(failed.status).toBe(500);
      const [sequence] = await getDb()
        .select({ lastNumber: documentSequences.lastNumber })
        .from(documentSequences)
        .where(
          and(
            eq(documentSequences.outletId, fixture.outletAId),
            eq(documentSequences.docType, "purchase_order"),
          ),
        );
      expect(sequence?.lastNumber).toBe(1);
      const [lines] = await getDb()
        .select({ count: sql<number>`count(*)::int` })
        .from(purchaseOrderLines);
      expect(lines?.count).toBe(2);
    } finally {
      await getDb().execute(
        sql.raw(`
          DROP TRIGGER IF EXISTS wp4_force_po_line_failure ON purchase_order_lines;
          DROP FUNCTION IF EXISTS wp4_force_po_line_failure();
        `),
      );
    }

    const next = await createPo();
    expect(next.status).toBe(201);
    const nextPo = purchaseOrderResponseSchema.parse(await next.json()).data;
    expect(nextPo.poNumber).toBe(firstPo.poNumber.replace(/\d{4}$/, "0002"));
  });

  it("lists with filters, excludes legacy statuses, and orders 404/403 correctly", async () => {
    const firstResponse = await createPo();
    const first = purchaseOrderResponseSchema.parse(await firstResponse.json()).data;
    await createPo(poBody({ supplierId: fixture.supplierA2Id }));

    const byStatus = purchaseOrderListResponseSchema.parse(
      await (
        await listPurchaseOrdersRoute(
          wp4Request(
            `/api/v1/outlets/${fixture.outletAId}/purchase-orders?status=ordered&supplierId=${fixture.supplierAId}`,
            { cookie: fixture.cookies.owner },
          ),
          routeContext({ id: fixture.outletAId }),
        )
      ).json(),
    );
    expect(byStatus.data.map((row) => row.id)).toEqual([first.id]);

    const search = purchaseOrderListResponseSchema.parse(
      await (
        await listPurchaseOrdersRoute(
          wp4Request(
            `/api/v1/outlets/${fixture.outletAId}/purchase-orders?q=${encodeURIComponent(first.poNumber)}`,
            { cookie: fixture.cookies.owner },
          ),
          routeContext({ id: fixture.outletAId }),
        )
      ).json(),
    );
    expect(search.data).toHaveLength(1);

    const cashier = await listPurchaseOrdersRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(cashier.status).toBe(403);
    expect((await errorBody(cashier)).code).toBe("PURCHASE_ORDER_READ_FORBIDDEN");

    const cashierCreate = await createPo(poBody(), { cookie: fixture.cookies.desk });
    expect(cashierCreate.status).toBe(403);
    expect((await errorBody(cashierCreate)).code).toBe("PURCHASE_ORDER_WRITE_FORBIDDEN");

    const crossOutlet = await listPurchaseOrdersRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletBId}/purchase-orders`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossOutlet.status).toBe(404);
    expect((await errorBody(crossOutlet)).code).toBe("OUTLET_NOT_FOUND");

    const fromAfterTo = await listPurchaseOrdersRoute(
      wp4Request(
        `/api/v1/outlets/${fixture.outletAId}/purchase-orders?from=2026-12-31&to=2026-12-01`,
        { cookie: fixture.cookies.owner },
      ),
      routeContext({ id: fixture.outletAId }),
    );
    expect(fromAfterTo.status).toBe(422);
  });
});
