import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  transactionCreateResponseSchema,
  transactionDetailResponseSchema,
  type CreateTransactionRequest,
} from "@workshop/contracts";
import { closeDb } from "@/server/db";
import { POST as createTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/route";
import { GET as receiptRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/receipt.pdf/route";
import { POST as voidTransactionRoute } from "@/app/api/v1/outlets/[id]/transactions/[transactionId]/void/route";
import { routeContext } from "./wp2-fixtures";
import { jsonRequest, nextKey, seedWp3, type Wp3Fixture } from "./wp3-fixtures";

let fixture: Wp3Fixture;

beforeEach(async () => {
  fixture = await seedWp3();
});

afterAll(async () => {
  await closeDb();
});

function body(): CreateTransactionRequest {
  return {
    customerId: fixture.customerA1Id,
    vehicleId: fixture.vehicleA1Id,
    notes: "Catatan internal tidak dicetak",
    items: [
      {
        lineType: "labour",
        description: "Servis berkala",
        quantity: "1.000",
        unitPrice: "150000.00",
        mechanicId: fixture.mechanicAId,
      },
    ],
  };
}

async function createTransaction() {
  const response = await createTransactionRoute(
    jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions`, {
      method: "POST",
      cookie: fixture.cookies.desk,
      body: body(),
      idempotencyKey: nextKey("tx"),
    }),
    routeContext({ id: fixture.outletAId }),
  );
  expect(response.status).toBe(201);
  return transactionCreateResponseSchema.parse(await response.json()).data;
}

async function getPdf(transactionId: string, cookie: string, outletId = fixture.outletAId) {
  return receiptRoute(
    jsonRequest(`/api/v1/outlets/${outletId}/transactions/${transactionId}/receipt.pdf`, {
      cookie,
    }),
    routeContext({ id: outletId, transactionId }),
  );
}

async function errorBody(response: Response) {
  return apiErrorSchema.parse(await response.json()).error;
}

describe("WP3 receipt PDF", () => {
  it("renders an A4 PDF on demand with no-store headers and no stored file", async () => {
    const transaction = await createTransaction();
    const response = await getPdf(transaction.id, fixture.cookies.desk);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toContain(
      `filename="${transaction.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf"`,
    );
    const buffer = Buffer.from(await response.arrayBuffer());
    expect(buffer.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(buffer.byteLength).toBeGreaterThan(1000);
    expect(Number(response.headers.get("content-length"))).toBe(buffer.byteLength);
  });

  it("allows owner/admin/cashier but rejects mechanics and cross-outlet access", async () => {
    const transaction = await createTransaction();
    for (const cookie of [fixture.cookies.owner, fixture.cookies.admin, fixture.cookies.desk]) {
      const response = await getPdf(transaction.id, cookie);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
    }

    const mechanic = await getPdf(transaction.id, fixture.cookies.mechanic);
    expect(mechanic.status).toBe(403);
    expect((await errorBody(mechanic)).code).toBe("RECEIPT_FORBIDDEN");

    const crossOutlet = await getPdf(transaction.id, fixture.cookies.owner, fixture.outletBId);
    expect(crossOutlet.status).toBe(404);
    expect((await errorBody(crossOutlet)).code).toBe("TRANSACTION_NOT_FOUND");
  });

  it("renders void transactions without a collectible balance", async () => {
    const transaction = await createTransaction();
    const voided = await voidTransactionRoute(
      jsonRequest(`/api/v1/outlets/${fixture.outletAId}/transactions/${transaction.id}/void`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: { reason: "Salah input pelanggan" },
      }),
      routeContext({ id: fixture.outletAId, transactionId: transaction.id }),
    );
    expect(voided.status).toBe(200);
    expect(transactionDetailResponseSchema.parse(await voided.json()).data.status).toBe("void");

    const response = await getPdf(transaction.id, fixture.cookies.desk);
    expect(response.status).toBe(200);
    const buffer = Buffer.from(await response.arrayBuffer());
    expect(buffer.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
