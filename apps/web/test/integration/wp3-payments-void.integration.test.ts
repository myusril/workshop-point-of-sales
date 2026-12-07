import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  paymentCreateResponseSchema,
  transactionCreateResponseSchema,
  transactionDetailResponseSchema,
  type CreateTransactionRequest,
  type TransactionDetail,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, payments, serviceTransactions, stockMovements } from "@/server/db/schema";
import { POST as createTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/route";
import { GET as getTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/route";
import { POST as createPaymentRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/payments/route";
import { POST as voidTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/void/route";
import { GET as listTransactionsRoute } from "@/app/api/v1/outlets/[id]/transactions/route";
import { transactionListResponseSchema } from "@workshop/contracts";
import { routeContext } from "./wp2-fixtures";
import { jsonRequest, nextKey, seedWp3, stockOnHand, type Wp3Fixture } from "./wp3-fixtures";

let fixture: Wp3Fixture;

beforeEach(async () => {
  fixture = await seedWp3();
});

afterAll(async () => {
  await closeDb();
});

function body(overrides: Partial<CreateTransactionRequest> = {}): CreateTransactionRequest {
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

async function create(
  options: { cookie?: string; key?: string; body?: CreateTransactionRequest } = {},
): Promise<{ detail: TransactionDetail; key: string }> {
  const key = options.key ?? nextKey("tx");
  const response = await createTransactionRoute(
    jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions`, {
      method: "POST",
      cookie: options.cookie ?? fixture.cookies.desk,
      body: options.body ?? body(),
      idempotencyKey: key,
    }),
    routeContext({ id: fixture.outletAId }),
  );
  expect(response.status).toBe(201);
  return { detail: transactionCreateResponseSchema.parse(await response.json()).data, key };
}

async function pay(
  transactionId: string,
  input: Record<string, unknown>,
  options: { cookie?: string; key?: string } = {},
) {
  return createPaymentRoute(
    jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions/${transactionId}/payments`, {
      method: "POST",
      cookie: options.cookie ?? fixture.cookies.desk,
      body: input,
      idempotencyKey: options.key ?? nextKey("pay"),
    }),
    routeContext({ id: fixture.outletAId, transactionId }),
  );
}

async function voidRequest(
  transactionId: string,
  input: Record<string, unknown>,
  cookie = fixture.cookies.owner,
  outletId = fixture.outletAId,
) {
  return voidTransactionRoute(
    jsonRequest(`/api/v1/outlets/${outletId}/transactions/${transactionId}/void`, {
      method: "POST",
      cookie,
      body: input,
    }),
    routeContext({ id: outletId, transactionId }),
  );
}

async function detail(cookie: string, transactionId: string): Promise<TransactionDetail> {
  const response = await getTransactionRoute(
    jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions/${transactionId}`, {
      cookie,
    }),
    routeContext({ id: fixture.outletAId, transactionId }),
  );
  return transactionDetailResponseSchema.parse(await response.json()).data;
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

describe("WP3 payments", () => {
  it("records partial and cash payments, computes change, and rejects overpayment and fully-paid rows", async () => {
    const { detail: transaction } = await create();
    const key = nextKey("pay");

    const first = await pay(
      transaction.id,
      { method: "transfer", amount: "50000.00", reference: "TRF-001" },
      { key },
    );
    expect(first.status).toBe(201);
    const firstBody = paymentCreateResponseSchema.parse(await first.json()).data;
    expect(firstBody.payment.changeAmount).toBeNull();
    expect(firstBody.transaction.paymentStatus).toBe("partial");
    expect(firstBody.transaction.balance).toBe("116500.00");

    const replay = await pay(
      transaction.id,
      { method: "transfer", amount: "50000.00", reference: "TRF-001" },
      { key },
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    expect(paymentCreateResponseSchema.parse(await replay.json()).data.payment.id).toBe(
      firstBody.payment.id,
    );

    const conflict = await pay(transaction.id, { method: "transfer", amount: "60000.00" }, { key });
    expect((await errorBody(conflict)).code).toBe("IDEMPOTENCY_KEY_CONFLICT");

    const overpay = await pay(transaction.id, { method: "transfer", amount: "200000.00" });
    const overpayError = await errorBody(overpay);
    expect(overpayError.code).toBe("PAYMENT_EXCEEDS_BALANCE");
    expect(overpayError.details).toEqual({ balance: "116500.00", requested: "200000.00" });
    expect(await countPayments(transaction.id)).toBe(1);

    const missingTender = await pay(transaction.id, { method: "cash", amount: "1000.00" });
    expect((await errorBody(missingTender)).code).toBe("PAYMENT_TENDERED_REQUIRED");
    const shortTender = await pay(transaction.id, {
      method: "cash",
      amount: "1000.00",
      tenderedAmount: "999.00",
    });
    expect((await errorBody(shortTender)).code).toBe("PAYMENT_TENDERED_INSUFFICIENT");
    const transferTender = await pay(transaction.id, {
      method: "transfer",
      amount: "1000.00",
      tenderedAmount: "1000.00",
    });
    expect((await errorBody(transferTender)).code).toBe("PAYMENT_TENDERED_NOT_ALLOWED");

    const settlement = await pay(transaction.id, {
      method: "cash",
      amount: "116500.00",
      tenderedAmount: "120000.00",
    });
    expect(settlement.status).toBe(201);
    const settled = paymentCreateResponseSchema.parse(await settlement.json()).data;
    expect(settled.payment.changeAmount).toBe("3500.00");
    expect(settled.transaction.paymentStatus).toBe("paid");
    expect(settled.transaction.balance).toBe("0.00");

    const extra = await pay(transaction.id, { method: "transfer", amount: "1.00" });
    expect((await errorBody(extra)).code).toBe("TRANSACTION_ALREADY_PAID");
    expect(await countPayments(transaction.id)).toBe(2);

    const saved = await detail(fixture.cookies.desk, transaction.id);
    expect(saved.paidAmount).toBe("166500.00");
    expect(saved.payments).toHaveLength(2);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "payment.record"),
          eq(auditEvents.entityId, firstBody.payment.id),
        ),
      );
    expect(audit?.metadata).toEqual({
      paymentId: firstBody.payment.id,
      method: "transfer",
      amount: "50000.00",
    });

    const mechanic = await pay(
      transaction.id,
      { method: "transfer", amount: "1.00" },
      {
        cookie: fixture.cookies.mechanic,
      },
    );
    expect(mechanic.status).toBe(403);
    expect((await errorBody(mechanic)).code).toBe("PAYMENT_WRITE_FORBIDDEN");
  });

  it("rejects payments on a void transaction", async () => {
    const { detail: transaction } = await create();
    const voided = await voidRequest(transaction.id, { reason: "Salah input pelanggan" });
    expect(voided.status).toBe(200);

    const response = await pay(transaction.id, { method: "transfer", amount: "1000.00" });
    expect(response.status).toBe(409);
    expect((await errorBody(response)).code).toBe("TRANSACTION_VOIDED");
  });
});

async function countPayments(transactionId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(payments)
    .where(eq(payments.transactionId, transactionId));
  return row?.count ?? 0;
}

describe("WP3 void", () => {
  it("requires Owner/Admin, a valid reason, and refund facts for paid transactions", async () => {
    const { detail: transaction } = await create();

    const cashier = await voidRequest(
      transaction.id,
      { reason: "Salah input pelanggan" },
      fixture.cookies.desk,
    );
    expect(cashier.status).toBe(403);
    expect((await errorBody(cashier)).code).toBe("TRANSACTION_VOID_FORBIDDEN");

    const mechanic = await voidRequest(
      transaction.id,
      { reason: "Salah input pelanggan" },
      fixture.cookies.mechanic,
    );
    expect(mechanic.status).toBe(403);

    const shortReason = await voidRequest(transaction.id, { reason: "rusak" });
    expect(shortReason.status).toBe(422);
    expect((await errorBody(shortReason)).code).toBe("VALIDATION_FAILED");

    const payment = await pay(transaction.id, { method: "transfer", amount: "100000.00" });
    expect(payment.status).toBe(201);

    const missingRefund = await voidRequest(transaction.id, { reason: "Salah input pelanggan" });
    const missingRefundError = await errorBody(missingRefund);
    expect(missingRefundError.code).toBe("REFUND_REQUIRED");
    expect(missingRefundError.details).toEqual({ paidAmount: "100000.00" });

    const crossOutlet = await voidRequest(
      transaction.id,
      {
        reason: "Salah input pelanggan",
        refundMethod: "transfer",
        refundReference: "REF-001",
      },
      fixture.cookies.owner,
      fixture.outletBId,
    );
    expect(crossOutlet.status).toBe(404);

    const success = await voidRequest(transaction.id, {
      reason: "Salah input pelanggan",
      refundMethod: "transfer",
      refundReference: "REF-001",
    });
    expect(success.status).toBe(200);
    const voided = transactionDetailResponseSchema.parse(await success.json()).data;
    expect(voided.status).toBe("void");
    expect(voided.paymentStatus).toBe("partial");
    expect(voided.balance).toBe("0.00");
    expect(voided.invoiceNumber).toBe(transaction.invoiceNumber);
    expect(voided.voidReason).toBe("Salah input pelanggan");
    expect(voided.refundMethod).toBe("transfer");
    expect(voided.payments[0]?.voidedAt).not.toBeNull();
    expect(voided.payments[0]?.voidedBy?.id).toBe(fixture.ownerId);

    const cashierView = await detail(fixture.cookies.desk, transaction.id);
    expect(cashierView.voidReason).toBeNull();
    expect(cashierView.refundReference).toBeNull();

    const repeat = await voidRequest(transaction.id, {
      reason: "Salah input pelanggan",
      refundMethod: "transfer",
      refundReference: "REF-001",
    });
    expect(repeat.status).toBe(409);
    expect((await errorBody(repeat)).code).toBe("TRANSACTION_ALREADY_VOID");

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(eq(auditEvents.action, "transaction.void"), eq(auditEvents.entityId, transaction.id)),
      );
    expect(audit?.metadata).toEqual({
      paymentCount: 1,
      refundedAmount: "100000.00",
      refundMethod: "transfer",
      partLineCount: 0,
      stockRestoredCount: 0,
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain("REF-001");
  });

  it("restores stock and payments exactly once while retaining the invoice", async () => {
    const { detail: transaction, key } = await create({
      body: body({
        items: [{ lineType: "part", partId: fixture.partBrakeId, quantity: "2.000" }],
      }),
    });
    expect(await stockOnHand(fixture.outletAId, fixture.partBrakeId)).toBe("8.000");
    expect(transaction.total).toBe("999000.00");

    await pay(transaction.id, { method: "transfer", amount: "100000.00" });
    const success = await voidRequest(transaction.id, {
      reason: "Pelanggan membatalkan pekerjaan",
      refundMethod: "transfer",
      refundReference: "REF-VOID-1",
    });
    expect(success.status).toBe(200);
    expect(await stockOnHand(fixture.outletAId, fixture.partBrakeId)).toBe("10.000");
    const movements = await getDb()
      .select({ type: stockMovements.type, delta: stockMovements.quantityDelta })
      .from(stockMovements)
      .where(eq(stockMovements.referenceId, transaction.id));
    expect(movements).toEqual([
      { type: "sale", delta: "-2.000" },
      { type: "void", delta: "2.000" },
    ]);

    const repeat = await voidRequest(transaction.id, {
      reason: "Pelanggan membatalkan pekerjaan",
      refundMethod: "transfer",
      refundReference: "REF-VOID-1",
    });
    expect(repeat.status).toBe(409);
    expect(await stockOnHand(fixture.outletAId, fixture.partBrakeId)).toBe("10.000");
    const movementsAfter = await getDb()
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.referenceId, transaction.id));
    expect(movementsAfter).toHaveLength(2);
    expect(await countPayments(transaction.id)).toBe(1);

    const invoiceCount = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(serviceTransactions)
      .where(eq(serviceTransactions.invoiceNumber, transaction.invoiceNumber));
    expect(invoiceCount[0]?.count).toBe(1);

    const replay = await createTransactionRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: body({
          items: [{ lineType: "part", partId: fixture.partBrakeId, quantity: "2.000" }],
        }),
        idempotencyKey: key,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(replay.status).toBe(200);
    const replayed = transactionCreateResponseSchema.parse(await replay.json()).data;
    expect(replayed.id).toBe(transaction.id);
    expect(replayed.status).toBe("void");
    expect(replayed.balance).toBe("0.00");

    const voidList = await listTransactionsRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions?status=void`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      transactionListResponseSchema.parse(await voidList.json()).data.map((row) => row.id),
    ).toContain(transaction.id);
  });

  it("rejects refund facts on an unpaid void and keeps the transaction readable", async () => {
    const { detail: transaction } = await create();
    const response = await voidRequest(transaction.id, {
      reason: "Salah input pelanggan",
      refundMethod: "cash",
      refundReference: "REF-UNPAID",
    });
    expect(response.status).toBe(422);
    expect((await errorBody(response)).code).toBe("VALIDATION_FAILED");

    const unpaidVoid = await voidRequest(transaction.id, { reason: "Salah input pelanggan" });
    expect(unpaidVoid.status).toBe(200);
    const voided = transactionDetailResponseSchema.parse(await unpaidVoid.json()).data;
    expect(voided.status).toBe("void");
    expect(voided.refundMethod).toBeNull();
    expect(voided.paidAmount).toBe("0.00");
    expect(voided.balance).toBe("0.00");
  });
});
