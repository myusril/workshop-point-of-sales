import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  mechanicTransactionDetailResponseSchema,
  stockListResponseSchema,
  mechanicVehicleHistoryResponseSchema,
  transactionCreateResponseSchema,
  transactionDetailResponseSchema,
  transactionListResponseSchema,
  vehicleHistoryResponseSchema,
  type CreateTransactionRequest,
  type TransactionDetail,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import {
  auditEvents,
  documentSequences,
  inventoryStock,
  serviceTransactions,
  stockMovements,
  vehicles,
} from "@/server/db/schema";
import {
  POST as createTransactionRoute,
  GET as listTransactionsRoute,
} from "@/app/api/v1/outlets/[id]/transactions/route";
import { GET as getTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/route";
import { POST as createPaymentRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/payments/route";
import { POST as voidTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/void/route";
import { GET as vehicleHistoryRoute } from "@/app/api/v1/outlets/[id]/vehicles/[vehicleId]/history/route";
import { POST as adjustStockRoute } from "@/app/api/v1/outlets/[id]/stock/adjustments/route";
import { GET as listStockRoute } from "@/app/api/v1/outlets/[id]/stock/route";
import { routeContext } from "./wp2-fixtures";
import { jsonRequest, nextKey, seedWp3, stockOnHand, type Wp3Fixture } from "./wp3-fixtures";

let fixture: Wp3Fixture;

beforeEach(async () => {
  fixture = await seedWp3();
});

afterAll(async () => {
  await closeDb();
});

type Body = CreateTransactionRequest;

function txBody(overrides: Partial<Body> = {}): Body {
  return {
    customerId: fixture.customerA1Id,
    vehicleId: fixture.vehicleA1Id,
    items: [
      {
        lineType: "labour",
        description: "Servis berkala",
        quantity: "1.000",
        unitPrice: "150000.00",
      },
    ],
    ...overrides,
  };
}

async function createTransaction(
  cookie: string,
  body: Body,
  key: string = nextKey("tx"),
  outletId: string = fixture.outletAId,
) {
  return createTransactionRoute(
    jsonRequest(`/api/v1/outlets/${outletId}/transactions`, {
      method: "POST",
      cookie,
      body,
      idempotencyKey: key,
    }),
    routeContext({ id: outletId }),
  );
}

async function createOk(cookie: string, body: Body): Promise<TransactionDetail> {
  const response = await createTransaction(cookie, body);
  expect(response.status).toBe(201);
  return transactionCreateResponseSchema.parse(await response.json()).data;
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

async function getDetail(cookie: string, transactionId: string) {
  return getTransactionRoute(
    jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions/${transactionId}`, {
      cookie,
    }),
    routeContext({ id: fixture.outletAId, transactionId }),
  );
}

async function stockLedger(outletId: string, partId: string): Promise<string> {
  const [row] = await getDb()
    .select({ total: sql<string>`coalesce(sum(${stockMovements.quantityDelta}), 0)::text` })
    .from(stockMovements)
    .where(and(eq(stockMovements.outletId, outletId), eq(stockMovements.partId, partId)));
  return row?.total ?? "0";
}

describe("WP3 transactions", () => {
  it("saves labour-only, parts-only, mixed, and partial+settlement shapes with exact totals", async () => {
    const labour = await createOk(fixture.cookies.desk, txBody());
    expect(labour.subtotal).toBe("150000.00");
    expect(labour.taxAmount).toBe("16500.00");
    expect(labour.total).toBe("166500.00");
    expect(labour.status).toBe("final");
    expect(labour.paymentStatus).toBe("unpaid");

    const parts = await createOk(
      fixture.cookies.desk,
      txBody({
        items: [{ lineType: "part", partId: fixture.partOilId, quantity: "2.000" }],
      }),
    );
    expect(parts.subtotal).toBe("190000.00");
    expect(parts.taxAmount).toBe("20900.00");
    expect(parts.total).toBe("210900.00");
    expect(parts.items[0]?.part?.sku).toBe("WP3-OIL");
    expect(parts.items[0]?.unitCost).toBeNull();
    expect(await stockOnHand(fixture.outletAId, fixture.partOilId)).toBe("8.000");

    const mixed = await createOk(
      fixture.cookies.desk,
      txBody({
        items: [
          {
            lineType: "labour",
            description: "Servis + rem",
            quantity: "1.000",
            unitPrice: "150000.00",
          },
          { lineType: "part", partId: fixture.partBrakeId, quantity: "1.000" },
        ],
      }),
    );
    expect(mixed.subtotal).toBe("600000.00");
    expect(mixed.taxAmount).toBe("66000.00");
    expect(mixed.total).toBe("666000.00");
    expect(await stockOnHand(fixture.outletAId, fixture.partBrakeId)).toBe("9.000");

    const partialTarget = await createOk(fixture.cookies.desk, txBody());
    const firstPayment = await createPaymentRoute(
      jsonRequest(
        `/api/v1/outlets/${fixture.outletAId}/transactions/${partialTarget.id}/payments`,
        {
          method: "POST",
          cookie: fixture.cookies.desk,
          body: { method: "transfer", amount: "100000.00", reference: "TRF-1" },
          idempotencyKey: nextKey("pay"),
        },
      ),
      routeContext({ id: fixture.outletAId, transactionId: partialTarget.id }),
    );
    expect(firstPayment.status).toBe(201);
    const partialDetail = transactionDetailResponseSchema.parse(
      await (await getDetail(fixture.cookies.desk, partialTarget.id)).json(),
    ).data;
    expect(partialDetail.paymentStatus).toBe("partial");
    expect(partialDetail.balance).toBe("66500.00");

    const secondPayment = await createPaymentRoute(
      jsonRequest(
        `/api/v1/outlets/${fixture.outletAId}/transactions/${partialTarget.id}/payments`,
        {
          method: "POST",
          cookie: fixture.cookies.desk,
          body: {
            method: "cash",
            amount: "66500.00",
            tenderedAmount: "100000.00",
          },
          idempotencyKey: nextKey("pay"),
        },
      ),
      routeContext({ id: fixture.outletAId, transactionId: partialTarget.id }),
    );
    expect(secondPayment.status).toBe(201);
    const paidDetail = transactionDetailResponseSchema.parse(
      await (await getDetail(fixture.cookies.desk, partialTarget.id)).json(),
    ).data;
    expect(paidDetail.paymentStatus).toBe("paid");
    expect(paidDetail.balance).toBe("0.00");
    expect(paidDetail.payments.at(-1)?.changeAmount).toBe("33500.00");
  });

  it("aggregates duplicate part lines under one lock and one sale movement", async () => {
    const detail = await createOk(
      fixture.cookies.desk,
      txBody({
        items: [
          { lineType: "part", partId: fixture.partOilId, quantity: "1.000" },
          { lineType: "part", partId: fixture.partOilId, quantity: "1.500" },
        ],
      }),
    );
    expect(detail.items).toHaveLength(2);
    expect(await stockOnHand(fixture.outletAId, fixture.partOilId)).toBe("7.500");
    const movements = await getDb()
      .select({ delta: stockMovements.quantityDelta, type: stockMovements.type })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.referenceId, detail.id),
          eq(stockMovements.referenceType, "service_transaction"),
        ),
      );
    expect(movements).toEqual([{ delta: "-2.500", type: "sale" }]);
    expect(await stockLedger(fixture.outletAId, fixture.partOilId)).toBe("7.500");
  });

  it("rejects shortages without writes, blocks cashier overrides, and lets Owner oversell with an audited reason", async () => {
    const before = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(serviceTransactions);
    const response = await createTransaction(
      fixture.cookies.desk,
      txBody({
        items: [{ lineType: "part", partId: fixture.partFilterId, quantity: "11.000" }],
      }),
    );
    const shortage = await errorBody(response);
    expect(shortage.code).toBe("STOCK_INSUFFICIENT");
    expect(shortage.details).toMatchObject({
      partId: fixture.partFilterId,
      requested: "11",
      available: "10",
    });
    const after = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(serviceTransactions);
    expect(after[0]?.count).toBe(before[0]?.count);
    expect(await stockOnHand(fixture.outletAId, fixture.partFilterId)).toBe("10.000");

    const cashierOverride = await createTransaction(
      fixture.cookies.desk,
      txBody({
        stockOverrideReason: "Stok fisik sudah dihitung ulang",
        items: [{ lineType: "part", partId: fixture.partFilterId, quantity: "11.000" }],
      }),
    );
    expect((await errorBody(cashierOverride)).code).toBe("STOCK_OVERRIDE_FORBIDDEN");

    const reason = "Stok fisik sudah dihitung ulang oleh owner";
    const override = await createOk(
      fixture.cookies.owner,
      txBody({
        stockOverrideReason: reason,
        items: [{ lineType: "part", partId: fixture.partFilterId, quantity: "11.000" }],
      }),
    );
    expect(override.total).toBe("732600.00"); // 11 * 60000 = 660000 + 11%
    expect(await stockOnHand(fixture.outletAId, fixture.partFilterId)).toBe("-1.000");
    expect(await stockLedger(fixture.outletAId, fixture.partFilterId)).toBe("-1.000");
    const [movement] = await getDb()
      .select({ note: stockMovements.note, delta: stockMovements.quantityDelta })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.referenceId, override.id),
          eq(stockMovements.partId, fixture.partFilterId),
        ),
      );
    expect(movement).toEqual({ note: reason, delta: "-11.000" });
    const [overrideAudit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.stock_override"),
          eq(auditEvents.entityId, override.id),
        ),
      );
    expect(overrideAudit?.metadata).toEqual({
      partId: fixture.partFilterId,
      requested: "11",
      available: "10",
      override: true,
    });
    expect(JSON.stringify(overrideAudit?.metadata)).not.toContain(reason);

    const stockList = await listStockRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/stock`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const stockPage = stockListResponseSchema.parse(await stockList.json());
    const filterRow = stockPage.data.find((row) => row.part.id === fixture.partFilterId);
    expect(filterRow).toMatchObject({ quantityOnHand: "-1.000", lowStock: true });
  });

  it("rejects over-large discounts and customer/vehicle mismatches as validation errors", async () => {
    const badLineDiscount = await createTransaction(
      fixture.cookies.owner,
      txBody({
        items: [
          {
            lineType: "labour",
            description: "Diskon melebihi",
            quantity: "1.000",
            unitPrice: "10000.00",
            discountAmount: "10001.00",
            overrideReasonCode: "goodwill",
          },
        ],
      }),
    );
    const lineError = await errorBody(badLineDiscount);
    expect(lineError.code).toBe("VALIDATION_FAILED");
    expect(JSON.stringify(lineError.details)).toContain("items.0.discountAmount");

    const badHeaderDiscount = await createTransaction(
      fixture.cookies.owner,
      txBody({
        discountAmount: "150001.00",
        discountReasonCode: "goodwill",
      }),
    );
    const headerError = await errorBody(badHeaderDiscount);
    expect(headerError.code).toBe("VALIDATION_FAILED");
    expect(JSON.stringify(headerError.details)).toContain("discountAmount");

    const mismatch = await createTransaction(
      fixture.cookies.desk,
      txBody({
        customerId: fixture.customerA2Id,
      }),
    );
    expect(mismatch.status).toBe(422);
    expect((await errorBody(mismatch)).code).toBe("VEHICLE_CUSTOMER_MISMATCH");
  });

  it("keeps WP2 negative stock adjustment at 409 after the CHECK removal", async () => {
    const response = await adjustStockRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/stock/adjustments`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: {
          partId: fixture.partOilId,
          quantityDelta: "-99.000",
          unitCost: "65000.00",
          reason: "Koreksi stok negatif",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(response.status).toBe(409);
    expect((await errorBody(response)).code).toBe("STOCK_INSUFFICIENT");
    expect(await stockOnHand(fixture.outletAId, fixture.partOilId)).toBe("10.000");
  });

  it("assigns twenty unique invoices under concurrent saves", async () => {
    const [before] = await getDb()
      .select({ lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, fixture.outletAId),
          eq(documentSequences.docType, "service_invoice"),
        ),
      );
    const responses = await Promise.all(
      Array.from({ length: 20 }, () => createTransaction(fixture.cookies.desk, txBody())),
    );
    const details = await Promise.all(
      responses.map(async (response) => {
        expect(response.status).toBe(201);
        return transactionCreateResponseSchema.parse(await response.json()).data;
      }),
    );
    expect(new Set(details.map((detail) => detail.invoiceNumber)).size).toBe(20);
    const [after] = await getDb()
      .select({ lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, fixture.outletAId),
          eq(documentSequences.docType, "service_invoice"),
        ),
      );
    expect((after?.lastNumber ?? 0) - (before?.lastNumber ?? 0)).toBe(20);
  });

  it("replays idempotent creates, conflicts on a different body, and rejects missing or invalid keys", async () => {
    const key = nextKey("idem");
    const body = txBody();
    const first = await createTransaction(fixture.cookies.desk, body, key);
    expect(first.status).toBe(201);
    const firstDetail = transactionCreateResponseSchema.parse(await first.json()).data;

    const replay = await createTransaction(fixture.cookies.desk, body, key);
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    const replayDetail = transactionCreateResponseSchema.parse(await replay.json()).data;
    expect(replayDetail.id).toBe(firstDetail.id);

    const conflict = await createTransaction(fixture.cookies.desk, txBody({ odometer: 777 }), key);
    expect((await errorBody(conflict)).code).toBe("IDEMPOTENCY_KEY_CONFLICT");

    const missing = await createTransactionRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(missing.status).toBe(400);
    expect((await errorBody(missing)).code).toBe("IDEMPOTENCY_KEY_REQUIRED");

    const invalid = await createTransaction(fixture.cookies.desk, body, "short");
    expect(invalid.status).toBe(400);
    expect((await errorBody(invalid)).code).toBe("IDEMPOTENCY_KEY_INVALID");

    const concurrentKey = nextKey("idem-race");
    const concurrent = await Promise.all([
      createTransaction(fixture.cookies.desk, txBody(), concurrentKey),
      createTransaction(fixture.cookies.desk, txBody(), concurrentKey),
    ]);
    const statuses = concurrent.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 201]);
    const ids = await Promise.all(
      concurrent.map(
        async (response) => transactionCreateResponseSchema.parse(await response.json()).data.id,
      ),
    );
    expect(ids[0]).toBe(ids[1]);
  });

  it("updates odometer forward only and audits allow-listed metadata without notes", async () => {
    const notes = "Catatan rahasia pelanggan 0811-0000-0001";
    const detail = await createOk(
      fixture.cookies.desk,
      txBody({
        odometer: 5000,
        notes,
        items: [
          {
            lineType: "labour",
            description: "Servis berkala",
            quantity: "1.000",
            unitPrice: "150000.00",
            mechanicId: fixture.mechanicAId,
          },
        ],
      }),
    );
    const [vehicle] = await getDb()
      .select({ lastOdometer: vehicles.lastOdometer })
      .from(vehicles)
      .where(eq(vehicles.id, fixture.vehicleA1Id));
    expect(vehicle?.lastOdometer).toBe(5000);
    expect(detail.notes).toBe(notes);

    await createOk(fixture.cookies.desk, txBody({ odometer: 4000 }));
    const [unchanged] = await getDb()
      .select({ lastOdometer: vehicles.lastOdometer })
      .from(vehicles)
      .where(eq(vehicles.id, fixture.vehicleA1Id));
    expect(unchanged?.lastOdometer).toBe(5000);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(eq(auditEvents.action, "transaction.create"), eq(auditEvents.entityId, detail.id)),
      );
    expect(Object.keys(audit?.metadata ?? {}).sort()).toEqual([
      "discountAmount",
      "invoiceNumber",
      "itemCount",
      "labourLineCount",
      "partLineCount",
      "subtotal",
      "taxAmount",
      "total",
    ]);
    expect(JSON.stringify(audit?.metadata)).not.toContain(notes);
  });

  it("enforces price and discount overrides by role and audits only reason codes", async () => {
    const cashierPrice = await createTransaction(
      fixture.cookies.desk,
      txBody({
        items: [
          {
            lineType: "part",
            partId: fixture.partOilId,
            quantity: "1.000",
            unitPrice: "90000.00",
            overrideReasonCode: "promotion",
          },
        ],
      }),
    );
    expect((await errorBody(cashierPrice)).code).toBe("PRICE_OVERRIDE_FORBIDDEN");

    const ownerPrice = await createOk(
      fixture.cookies.owner,
      txBody({
        items: [
          {
            lineType: "part",
            partId: fixture.partOilId,
            quantity: "1.000",
            unitPrice: "90000.00",
            overrideReasonCode: "promotion",
          },
        ],
      }),
    );
    const [priceAudit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.price_override"),
          eq(auditEvents.entityId, ownerPrice.id),
        ),
      );
    expect(priceAudit?.metadata).toMatchObject({
      partId: fixture.partOilId,
      catalogueUnitPrice: "95000.00",
      overrideUnitPrice: "90000.00",
      quantity: "1",
      reasonCode: "promotion",
    });

    const cashierDiscount = await createTransaction(
      fixture.cookies.desk,
      txBody({
        items: [
          {
            lineType: "labour",
            description: "Diskon",
            quantity: "1.000",
            unitPrice: "150000.00",
            discountAmount: "10000.00",
            overrideReasonCode: "goodwill",
          },
        ],
      }),
    );
    expect((await errorBody(cashierDiscount)).code).toBe("DISCOUNT_OVERRIDE_FORBIDDEN");

    const ownerDiscount = await createOk(
      fixture.cookies.owner,
      txBody({
        discountAmount: "5000.00",
        discountReasonCode: "customer_agreement",
      }),
    );
    expect(ownerDiscount.discountAmount).toBe("5000.00");
    expect(ownerDiscount.total).toBe("160950.00"); // 150000 - 5000 + 11%
    const [discountAudit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "transaction.discount_override"),
          eq(auditEvents.entityId, ownerDiscount.id),
        ),
      );
    expect(discountAudit?.metadata).toEqual({
      scope: "transaction",
      reasonCode: "customer_agreement",
      discountAmount: "5000.00",
    });
  });

  it("filters history with cursor pagination and rejects mechanic list access", async () => {
    const first = await createOk(fixture.cookies.desk, txBody());
    const second = await createOk(fixture.cookies.desk, txBody());
    const list = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions?limit=1`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const pageOne = transactionListResponseSchema.parse(await list.json());
    expect(pageOne.data).toHaveLength(1);
    expect(pageOne.data[0]?.id).toBe(second.id);
    expect(pageOne.nextCursor).toBeTruthy();

    const pageTwoResponse = await listTransactionsRoute(
      jsonRequest(
        `/api/v1/outlets/${fixture.outletAId}/transactions?limit=1&cursor=${pageOne.nextCursor}`,
        { cookie: fixture.cookies.desk },
      ),
      routeContext({ id: fixture.outletAId }),
    );
    const pageTwo = transactionListResponseSchema.parse(await pageTwoResponse.json());
    expect(pageTwo.data[0]?.id).toBe(first.id);

    const byInvoice = await listTransactionsRoute(
      jsonRequest(
        `/api/v1/outlets/${fixture.outletAId}/transactions?q=${encodeURIComponent(first.invoiceNumber)}`,
        { cookie: fixture.cookies.desk },
      ),
      routeContext({ id: fixture.outletAId }),
    );
    expect(transactionListResponseSchema.parse(await byInvoice.json()).data[0]?.id).toBe(first.id);

    const byCustomer = await listTransactionsRoute(
      jsonRequest(
        `/api/v1/outlets/${fixture.outletAId}/transactions?customerId=${fixture.customerA1Id}&vehicleId=${fixture.vehicleA1Id}`,
        { cookie: fixture.cookies.desk },
      ),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      transactionListResponseSchema.parse(await byCustomer.json()).data.map((row) => row.id),
    ).toEqual([second.id, first.id]);

    const mechanicList = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicList.status).toBe(403);
    expect((await errorBody(mechanicList)).code).toBe("TRANSACTION_READ_FORBIDDEN");
  });

  it("returns only assigned labour lines to mechanics and keeps full history for financial roles", async () => {
    const assigned = await createOk(
      fixture.cookies.desk,
      txBody({
        items: [
          {
            lineType: "labour",
            description: "Pekerjaan mekanik",
            quantity: "1.000",
            unitPrice: "150000.00",
            mechanicId: fixture.mechanicAId,
          },
          {
            lineType: "labour",
            description: "Pekerjaan lain",
            quantity: "1.000",
            unitPrice: "100000.00",
          },
          { lineType: "part", partId: fixture.partOilId, quantity: "1.000" },
        ],
      }),
    );

    const mechanicDetail = await getDetail(fixture.cookies.mechanic, assigned.id);
    expect(mechanicDetail.status).toBe(200);
    const restricted = mechanicTransactionDetailResponseSchema.parse(
      await mechanicDetail.json(),
    ).data;
    expect(restricted).not.toHaveProperty("payments");
    expect(restricted).not.toHaveProperty("total");
    expect(restricted).not.toHaveProperty("customer");
    expect(restricted.items).toHaveLength(1);
    expect(restricted.items[0]?.description).toBe("Pekerjaan mekanik");

    const unassigned = await createOk(fixture.cookies.desk, txBody());
    const denied = await getDetail(fixture.cookies.mechanic, unassigned.id);
    expect(denied.status).toBe(404);
    expect((await errorBody(denied)).code).toBe("TRANSACTION_NOT_FOUND");

    const mechanicHistory = await vehicleHistoryRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/vehicles/${fixture.vehicleA1Id}/history`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId, vehicleId: fixture.vehicleA1Id }),
    );
    const mechanicPage = mechanicVehicleHistoryResponseSchema.parse(await mechanicHistory.json());
    expect(mechanicPage.data.map((row) => row.id)).toContain(assigned.id);
    expect(mechanicPage.data.map((row) => row.id)).not.toContain(unassigned.id);
    expect(mechanicPage.data[0]).not.toHaveProperty("total");
    expect(
      mechanicPage.data.every((row) => row.items.every((item) => item.lineType === "labour")),
    ).toBe(true);

    const cashierHistory = await vehicleHistoryRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/vehicles/${fixture.vehicleA1Id}/history`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId, vehicleId: fixture.vehicleA1Id }),
    );
    const cashierPage = vehicleHistoryResponseSchema.parse(await cashierHistory.json());
    expect(cashierPage.data.length).toBeGreaterThanOrEqual(2);
    expect(cashierPage.data.find((row) => row.id === assigned.id)?.items).toHaveLength(3);

    const emptyHistory = await vehicleHistoryRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/vehicles/${fixture.vehicleA2Id}/history`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId, vehicleId: fixture.vehicleA2Id }),
    );
    expect(vehicleHistoryResponseSchema.parse(await emptyHistory.json()).data).toEqual([]);
  });

  it("hides cross-outlet vehicles and transactions behind 404", async () => {
    const crossVehicle = await createTransaction(
      fixture.cookies.owner,
      {
        customerId: fixture.customerB1Id,
        vehicleId: fixture.vehicleB1Id,
        items: txBody().items,
      },
      nextKey("cross"),
      fixture.outletAId,
    );
    expect(crossVehicle.status).toBe(404);
    expect((await errorBody(crossVehicle)).code).toBe("VEHICLE_NOT_FOUND");

    const created = await createOk(fixture.cookies.desk, txBody());
    const wrongOutlet = await getTransactionRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletBId}/transactions/${created.id}`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletBId, transactionId: created.id }),
    );
    expect(wrongOutlet.status).toBe(404);
    expect((await errorBody(wrongOutlet)).code).toBe("TRANSACTION_NOT_FOUND");
  });

  it("keeps the list readable for void rows and supports status/payment filters", async () => {
    const detail = await createOk(fixture.cookies.desk, txBody());
    const voidResponse = await voidTransactionRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions/${detail.id}/void`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: { reason: "Salah input pelanggan" },
      }),
      routeContext({ id: fixture.outletAId, transactionId: detail.id }),
    );
    expect(voidResponse.status).toBe(200);

    const finalOnly = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions?status=final`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      transactionListResponseSchema
        .parse(await finalOnly.json())
        .data.some((row) => row.id === detail.id),
    ).toBe(false);

    const voidOnly = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions?status=void`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const voidPage = transactionListResponseSchema.parse(await voidOnly.json());
    expect(voidPage.data.map((row) => row.id)).toContain(detail.id);

    const paidFilter = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions?paymentStatus=paid`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(transactionListResponseSchema.parse(await paidFilter.json()).data).toEqual([]);
  });

  it("accepts a negative on-hand as a database fact after dropping the CHECK", async () => {
    const constraint = await getDb().execute(
      sql`select conname from pg_constraint where conname = 'inventory_stock_on_hand_non_negative'`,
    );
    expect(constraint.rows).toEqual([]);

    await getDb()
      .update(inventoryStock)
      .set({ quantityOnHand: "-5.000" })
      .where(
        and(
          eq(inventoryStock.outletId, fixture.outletAId),
          eq(inventoryStock.partId, fixture.partOilId),
        ),
      );
    expect(await stockOnHand(fixture.outletAId, fixture.partOilId)).toBe("-5.000");
  });

  it("returns the invoice sequence to its prior value when a save fails", async () => {
    const [before] = await getDb()
      .select({ lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, fixture.outletAId),
          eq(documentSequences.docType, "service_invoice"),
        ),
      );
    const response = await createTransaction(
      fixture.cookies.desk,
      txBody({
        items: [{ lineType: "part", partId: fixture.partBrakeId, quantity: "99.000" }],
      }),
    );
    expect((await errorBody(response)).code).toBe("STOCK_INSUFFICIENT");
    const [after] = await getDb()
      .select({ lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, fixture.outletAId),
          eq(documentSequences.docType, "service_invoice"),
        ),
      );
    expect(after?.lastNumber ?? 0).toBe(before?.lastNumber ?? 0);
  });
});
