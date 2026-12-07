import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  goodsReceiptListResponseSchema,
  goodsReceiptResponseSchema,
  purchaseOrderResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import {
  goodsReceipts,
  inventoryStock,
  parts,
  purchaseOrderLines,
  stockMovements,
} from "@/server/db/schema";
import { POST as createPurchaseOrderRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/route";
import { GET as getPurchaseOrderRoute } from "@/app/api/v1/outlets/[id]/purchase-orders/[purchaseOrderId]/route";
import {
  GET as listReceiptsRoute,
  POST as createReceiptRoute,
} from "@/app/api/v1/outlets/[id]/purchase-orders/[purchaseOrderId]/receipts/route";
import { routeContext } from "./wp2-fixtures";
import { seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

type PoLine = { id: string; partId: string; sku: string };

async function createPo(lines: { partId: string; quantityOrdered: string; unitCost: string }[]) {
  const response = await createPurchaseOrderRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders`, {
      method: "POST",
      cookie: fixture.cookies.owner,
      body: { supplierId: fixture.supplierAId, lines },
    }),
    routeContext({ id: fixture.outletAId }),
  );
  expect(response.status).toBe(201);
  return purchaseOrderResponseSchema.parse(await response.json()).data;
}

function lineFor(
  po: { lines: { id: string; part: { id: string; sku: string } }[] },
  sku: string,
): PoLine {
  const line = po.lines.find((candidate) => candidate.part.sku === sku);
  if (!line) throw new Error(`Missing PO line ${sku}`);
  return { id: line.id, partId: line.part.id, sku: line.part.sku };
}

async function receive(
  purchaseOrderId: string,
  lines: { purchaseOrderLineId: string; quantityReceived: string }[],
  options: { cookie?: string; outletId?: string } = {},
) {
  const outletId = options.outletId ?? fixture.outletAId;
  return createReceiptRoute(
    wp4Request(`/api/v1/outlets/${outletId}/purchase-orders/${purchaseOrderId}/receipts`, {
      method: "POST",
      cookie: options.cookie ?? fixture.cookies.owner,
      body: { lines },
    }),
    routeContext({ id: outletId, purchaseOrderId }),
  );
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

async function onHand(partId: string): Promise<string> {
  const [row] = await getDb()
    .select({ quantityOnHand: inventoryStock.quantityOnHand })
    .from(inventoryStock)
    .where(and(eq(inventoryStock.outletId, fixture.outletAId), eq(inventoryStock.partId, partId)));
  return row?.quantityOnHand ?? "missing";
}

async function ledger(partId: string): Promise<string> {
  const [row] = await getDb()
    .select({ total: sql<string>`coalesce(sum(${stockMovements.quantityDelta}), 0)::text` })
    .from(stockMovements)
    .where(and(eq(stockMovements.outletId, fixture.outletAId), eq(stockMovements.partId, partId)));
  return row?.total ?? "0";
}

describe("WP4 receiving", () => {
  it("receives partially then fully, updates stock/ledger/PO, and never rewrites part cost", async () => {
    const po = await createPo([
      { partId: fixture.partOilId, quantityOrdered: "10.000", unitCost: "65000.00" },
      { partId: fixture.partFilterId, quantityOrdered: "5.000", unitCost: "35000.00" },
    ]);
    const oilLine = lineFor(po, "WP4-OIL");
    const filterLine = lineFor(po, "WP4-FLT");

    const [costBefore] = await getDb()
      .select({ costPrice: parts.costPrice })
      .from(parts)
      .where(eq(parts.id, fixture.partOilId));

    const partialResponse = await receive(po.id, [
      { purchaseOrderLineId: oilLine.id, quantityReceived: "4.000" },
    ]);
    expect(partialResponse.status).toBe(201);
    const partial = goodsReceiptResponseSchema.parse(await partialResponse.json()).data;
    expect(partial.receiptNumber).toMatch(/^GR\/\d{6}\/PO\/\d{6}\/0001\/01$/);
    expect(partial.purchaseOrder.status).toBe("partially_received");
    expect(partial.lines[0]?.lineTotal).toBe("260000.00");
    expect(await onHand(fixture.partOilId)).toBe("4.000");
    expect(await ledger(fixture.partOilId)).toBe("4.000");

    const finalResponse = await receive(po.id, [
      { purchaseOrderLineId: oilLine.id, quantityReceived: "6.000" },
      { purchaseOrderLineId: filterLine.id, quantityReceived: "5.000" },
    ]);
    expect(finalResponse.status).toBe(201);
    const final = goodsReceiptResponseSchema.parse(await finalResponse.json()).data;
    expect(final.receiptNumber).toMatch(/\/02$/);
    expect(final.purchaseOrder.status).toBe("received");
    expect(await onHand(fixture.partOilId)).toBe("10.000");
    expect(await onHand(fixture.partFilterId)).toBe("5.000");
    expect(await ledger(fixture.partOilId)).toBe("10.000");
    expect(await ledger(fixture.partFilterId)).toBe("5.000");

    const detailResponse = await getPurchaseOrderRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders/${po.id}`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, purchaseOrderId: po.id }),
    );
    const detail = purchaseOrderResponseSchema.parse(await detailResponse.json()).data;
    expect(detail.status).toBe("received");
    expect(detail.receivedLineCount).toBe(2);
    expect(detail.receiptCount).toBe(2);
    expect(detail.lines.find((line) => line.part.sku === "WP4-OIL")?.quantityReceived).toBe(
      "10.000",
    );

    const [costAfter] = await getDb()
      .select({ costPrice: parts.costPrice })
      .from(parts)
      .where(eq(parts.id, fixture.partOilId));
    expect(costAfter?.costPrice).toBe(costBefore?.costPrice);

    const movements = await getDb()
      .select({
        type: stockMovements.type,
        quantityDelta: stockMovements.quantityDelta,
        unitCost: stockMovements.unitCost,
        referenceType: stockMovements.referenceType,
      })
      .from(stockMovements)
      .where(eq(stockMovements.referenceId, partial.id));
    expect(movements).toEqual([
      {
        type: "receipt",
        quantityDelta: "4.000",
        unitCost: "65000.00",
        referenceType: "goods_receipt",
      },
    ]);

    const receiptList = await listReceiptsRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders/${po.id}/receipts`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, purchaseOrderId: po.id }),
    );
    const receipts = goodsReceiptListResponseSchema.parse(await receiptList.json());
    expect(receipts.data).toHaveLength(2);
    expect(receipts.data.map((row) => row.lineCount)).toEqual([2, 1]);
  });

  it("rejects over-receive with details and writes no receipt, stock, or PO change", async () => {
    const po = await createPo([
      { partId: fixture.partOilId, quantityOrdered: "10.000", unitCost: "65000.00" },
    ]);
    const oilLine = lineFor(po, "WP4-OIL");
    expect(
      (await receive(po.id, [{ purchaseOrderLineId: oilLine.id, quantityReceived: "4.000" }]))
        .status,
    ).toBe(201);

    const beforeReceipts = await countReceipts(po.id);
    const beforeMovements = await countMovements(fixture.partOilId);
    const over = await receive(po.id, [
      { purchaseOrderLineId: oilLine.id, quantityReceived: "7.000" },
    ]);
    expect(over.status).toBe(422);
    const error = await errorBody(over);
    expect(error.code).toBe("RECEIPT_EXCEEDS_REMAINING");
    expect(error.details).toEqual({
      lines: [
        {
          purchaseOrderLineId: oilLine.id,
          partId: fixture.partOilId,
          partSku: "WP4-OIL",
          ordered: "10.000",
          received: "4.000",
          requested: "7.000",
          remaining: "6.000",
        },
      ],
    });
    expect(await countReceipts(po.id)).toBe(beforeReceipts);
    expect(await countMovements(fixture.partOilId)).toBe(beforeMovements);
    expect(await onHand(fixture.partOilId)).toBe("4.000");
    const [line] = await getDb()
      .select({ quantityReceived: purchaseOrderLines.quantityReceived })
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.id, oilLine.id));
    expect(line?.quantityReceived).toBe("4.000");
  });

  it("serializes two concurrent receipts on the same PO line", async () => {
    const po = await createPo([
      { partId: fixture.partOilId, quantityOrdered: "10.000", unitCost: "65000.00" },
    ]);
    const oilLine = lineFor(po, "WP4-OIL");

    const responses = await Promise.all([
      receive(po.id, [{ purchaseOrderLineId: oilLine.id, quantityReceived: "6.000" }]),
      receive(po.id, [{ purchaseOrderLineId: oilLine.id, quantityReceived: "6.000" }]),
    ]);
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 422]);
    expect(await onHand(fixture.partOilId)).toBe("6.000");
    expect(await ledger(fixture.partOilId)).toBe("6.000");
    expect(await countReceipts(po.id)).toBe(1);
  });

  it("rejects a line from another PO and a non-receivable PO", async () => {
    const poOne = await createPo([
      { partId: fixture.partOilId, quantityOrdered: "2.000", unitCost: "65000.00" },
    ]);
    const poTwo = await createPo([
      { partId: fixture.partFilterId, quantityOrdered: "2.000", unitCost: "35000.00" },
    ]);
    const foreignLine = lineFor(poTwo, "WP4-FLT");
    const mismatch = await receive(poOne.id, [
      { purchaseOrderLineId: foreignLine.id, quantityReceived: "1.000" },
    ]);
    expect(mismatch.status).toBe(422);
    expect(await errorBody(mismatch)).toEqual(
      expect.objectContaining({
        code: "RECEIPT_LINE_MISMATCH",
        details: { purchaseOrderLineId: foreignLine.id },
      }),
    );
    expect(await countReceipts(poOne.id)).toBe(0);
    expect(await onHand(fixture.partOilId)).toBe("missing");

    const oilLine = lineFor(poOne, "WP4-OIL");
    expect(
      (await receive(poOne.id, [{ purchaseOrderLineId: oilLine.id, quantityReceived: "2.000" }]))
        .status,
    ).toBe(201);
    const extra = await receive(poOne.id, [
      { purchaseOrderLineId: oilLine.id, quantityReceived: "1.000" },
    ]);
    expect(extra.status).toBe(409);
    expect(await errorBody(extra)).toEqual(
      expect.objectContaining({
        code: "PURCHASE_ORDER_NOT_RECEIVABLE",
        details: { status: "received" },
      }),
    );
  });

  it("enforces roles and outlet scope on receipts", async () => {
    const po = await createPo([
      { partId: fixture.partOilId, quantityOrdered: "2.000", unitCost: "65000.00" },
    ]);
    const oilLine = lineFor(po, "WP4-OIL");

    const cashierCreate = await receive(
      po.id,
      [{ purchaseOrderLineId: oilLine.id, quantityReceived: "1.000" }],
      { cookie: fixture.cookies.desk },
    );
    expect(cashierCreate.status).toBe(403);
    expect((await errorBody(cashierCreate)).code).toBe("RECEIVING_WRITE_FORBIDDEN");

    const cashierList = await listReceiptsRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/purchase-orders/${po.id}/receipts`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId, purchaseOrderId: po.id }),
    );
    expect(cashierList.status).toBe(403);
    expect((await errorBody(cashierList)).code).toBe("PURCHASE_ORDER_READ_FORBIDDEN");

    const crossOutlet = await receive(
      po.id,
      [{ purchaseOrderLineId: oilLine.id, quantityReceived: "1.000" }],
      { cookie: fixture.cookies.admin, outletId: fixture.outletBId },
    );
    expect(crossOutlet.status).toBe(404);
    expect((await errorBody(crossOutlet)).code).toBe("OUTLET_NOT_FOUND");
  });
});

async function countReceipts(purchaseOrderId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(goodsReceipts)
    .where(eq(goodsReceipts.purchaseOrderId, purchaseOrderId));
  return row?.count ?? 0;
}

async function countMovements(partId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(stockMovements)
    .where(and(eq(stockMovements.outletId, fixture.outletAId), eq(stockMovements.partId, partId)));
  return row?.count ?? 0;
}
