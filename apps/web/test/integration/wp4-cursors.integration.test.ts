import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db";
import { encodeCursor } from "@/server/pagination";
import { GET as listSuppliers } from "@/app/api/v1/outlets/[id]/suppliers/route";
import { GET as listPurchaseOrders } from "@/app/api/v1/outlets/[id]/purchase-orders/route";
import { GET as listSupplierInvoices } from "@/app/api/v1/outlets/[id]/supplier-invoices/route";
import { GET as aging } from "@/app/api/v1/outlets/[id]/supplier-invoices/aging/route";
import { routeContext } from "./wp2-fixtures";
import { seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

async function expectInvalidCursor(response: Response) {
  expect(response.status).toBe(422);
  const body = await response.json();
  expect(body.error.code).toBe("VALIDATION_FAILED");
  expect(body.error.details?.[0]?.path).toBe("cursor");
}

function listRequest(path: string, cursor: string) {
  return wp4Request(`/api/v1/outlets/${fixture.outletAId}${path}?cursor=${cursor}`, {
    cookie: fixture.cookies.owner,
  });
}

describe("WP4 cursor validation", () => {
  it("rejects a non-UUID supplier cursor id", async () => {
    const cursor = encodeCursor(["Supplier WP4 A"], "not-a-uuid");
    const response = await listSuppliers(
      listRequest("/suppliers", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects a non-UUID purchase-order cursor id", async () => {
    const cursor = encodeCursor([new Date().toISOString()], "not-a-uuid");
    const response = await listPurchaseOrders(
      listRequest("/purchase-orders", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects a non-date supplier-invoice cursor key", async () => {
    const cursor = encodeCursor(["not-a-date"], fixture.supplierAId);
    const response = await listSupplierInvoices(
      listRequest("/supplier-invoices", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects a non-date aging cursor key", async () => {
    const cursor = encodeCursor(["not-a-date"], fixture.supplierAId);
    const response = await aging(
      listRequest("/supplier-invoices/aging", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects a rollover supplier-invoice cursor date", async () => {
    const cursor = encodeCursor(["2025-02-30"], fixture.supplierAId);
    const response = await listSupplierInvoices(
      listRequest("/supplier-invoices", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects a rollover aging cursor date", async () => {
    const cursor = encodeCursor(["2025-02-30"], fixture.supplierAId);
    const response = await aging(
      listRequest("/supplier-invoices/aging", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });

  it("rejects control characters in a supplier cursor name", async () => {
    const cursor = encodeCursor(["\u0000"], fixture.supplierAId);
    const response = await listSuppliers(
      listRequest("/suppliers", cursor),
      routeContext({ id: fixture.outletAId }),
    );
    await expectInvalidCursor(response);
  });
});
