import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  apiErrorSchema,
  healthResponseSchema,
  meResponseSchema,
  membershipResponseSchema,
  outletListResponseSchema,
  outletResponseSchema,
} from "@workshop/contracts";
import { getAuth, resetAuthCache } from "@/server/auth";
import { resetEnvCache } from "@/server/env";
import { provisionUser } from "@/server/auth-users";
import { closeDb, getDb } from "@/server/db";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as meGet } from "@/app/api/v1/me/route";
import { GET as listOutlets, POST as createOutletRoute } from "@/app/api/v1/outlets/route";
import { GET as getOutletRoute } from "@/app/api/v1/outlets/[id]/route";
import { POST as membershipRoute } from "@/app/api/v1/outlets/[id]/memberships/route";

process.env.BETTER_AUTH_SECRET ??= "test-only-secret-value-0123456789abcdef";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
process.env.LOG_LEVEL = "error";

const baseUrl = "http://localhost:3000";
const ownerEmail = "owner@example.com";
const ownerPassword = "owner-test-password-123";
const cashierEmail = "cashier.a@example.com";
const cashierPassword = "cashier-test-password-123";

function request(
  path: string,
  options: { method?: string; cookie?: string; body?: unknown } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function signIn(email: string, password: string): Promise<string> {
  const response = await getAuth().handler(
    new Request(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    }),
  );
  expect(response.status).toBe(200);
  const cookies = response.headers.getSetCookie();
  expect(cookies.length).toBeGreaterThan(0);
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

async function truncateAll(): Promise<void> {
  await getDb().execute(sql`
    TRUNCATE TABLE
      users, sessions, accounts, verifications,
      outlets, outlet_memberships, mechanics, customers, vehicles,
      parts, inventory_stock, stock_movements,
      service_transactions, service_transaction_items, payments,
      document_sequences, suppliers, purchase_orders, purchase_order_lines,
      goods_receipts, goods_receipt_lines, supplier_invoices, supplier_payments,
      audit_events, import_jobs, idempotency_keys
    RESTART IDENTITY CASCADE
  `);
}

beforeAll(async () => {
  await migrate(getDb(), {
    migrationsFolder: fileURLToPath(new URL("../../../../drizzle", import.meta.url)),
  });
  await truncateAll();
  await provisionUser({
    email: ownerEmail,
    name: "Test Owner",
    password: ownerPassword,
    isOwner: true,
  });
});

afterAll(async () => {
  await closeDb();
});

describe("foundation", () => {
  it("reports database health", async () => {
    const response = await healthGet();
    expect(response.status).toBe(200);
    expect(healthResponseSchema.parse(await response.json()).data.database).toBe("ok");
  });

  it("returns 401 for an unauthenticated profile request", async () => {
    const response = await meGet(request("/api/v1/me"));
    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("lets the Owner create outlets, add a cashier, and isolates the cashier", async () => {
    const ownerCookie = await signIn(ownerEmail, ownerPassword);

    const meResponse = await meGet(request("/api/v1/me", { cookie: ownerCookie }));
    expect(meResponse.status).toBe(200);
    const me = meResponseSchema.parse(await meResponse.json());
    expect(me.data.user.email).toBe(ownerEmail);
    expect(me.data.user.isOwner).toBe(true);

    const outletAResponse = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: ownerCookie,
        body: { code: "TST-A", name: "Test Outlet A" },
      }),
    );
    expect(outletAResponse.status).toBe(201);
    const outletAId = outletResponseSchema.parse(await outletAResponse.json()).data.id;

    const outletBResponse = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: ownerCookie,
        body: { code: "TST-B", name: "Test Outlet B" },
      }),
    );
    expect(outletBResponse.status).toBe(201);
    const outletBId = outletResponseSchema.parse(await outletBResponse.json()).data.id;

    const duplicate = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: ownerCookie,
        body: { code: "TST-A", name: "Duplicate" },
      }),
    );
    expect(duplicate.status).toBe(409);

    const membership = await membershipRoute(
      request(`/api/v1/outlets/${outletAId}/memberships`, {
        method: "POST",
        cookie: ownerCookie,
        body: {
          role: "cashier",
          email: cashierEmail,
          name: "Test Cashier",
          password: cashierPassword,
        },
      }),
      { params: Promise.resolve({ id: outletAId }) },
    );
    expect(membership.status).toBe(201);
    const membershipBody = membershipResponseSchema.parse(await membership.json());
    expect(membershipBody.data.outletId).toBe(outletAId);
    expect(membershipBody.data.role).toBe("cashier");

    const cashierCookie = await signIn(cashierEmail, cashierPassword);

    const cashierOutlets = await listOutlets(request("/api/v1/outlets", { cookie: cashierCookie }));
    expect(cashierOutlets.status).toBe(200);
    const cashierOutletList = outletListResponseSchema.parse(await cashierOutlets.json());
    expect(cashierOutletList.data.map((outlet) => outlet.id)).toEqual([outletAId]);

    const ownOutlet = await getOutletRoute(
      request(`/api/v1/outlets/${outletAId}`, { cookie: cashierCookie }),
      { params: Promise.resolve({ id: outletAId }) },
    );
    expect(ownOutlet.status).toBe(200);

    const crossOutlet = await getOutletRoute(
      request(`/api/v1/outlets/${outletBId}`, { cookie: cashierCookie }),
      { params: Promise.resolve({ id: outletBId }) },
    );
    expect(crossOutlet.status).toBe(404);
    expect(apiErrorSchema.parse(await crossOutlet.json()).error.code).toBe("OUTLET_NOT_FOUND");

    const crossOutletMembership = await membershipRoute(
      request(`/api/v1/outlets/${outletBId}/memberships`, {
        method: "POST",
        cookie: cashierCookie,
        body: { role: "cashier", userId: "00000000-0000-4000-8000-000000000000" },
      }),
      { params: Promise.resolve({ id: outletBId }) },
    );
    expect(crossOutletMembership.status).toBe(404);

    const cashierCreateOutlet = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: cashierCookie,
        body: { code: "TST-C", name: "Forbidden Outlet" },
      }),
    );
    expect(cashierCreateOutlet.status).toBe(403);
    expect(apiErrorSchema.parse(await cashierCreateOutlet.json()).error.code).toBe(
      "OWNER_REQUIRED",
    );
  });

  it("rejects malformed outlet input with the error envelope", async () => {
    const ownerCookie = await signIn(ownerEmail, ownerPassword);
    const response = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: ownerCookie,
        body: { code: "lower case", name: "" },
      }),
    );
    expect(response.status).toBe(422);
    const body = apiErrorSchema.parse(await response.json());
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(Array.isArray(body.error.details)).toBe(true);

    const highTax = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: ownerCookie,
        body: { code: "TST-TAX", name: "Tax", taxRate: "150" },
      }),
    );
    expect(highTax.status).toBe(422);
  });

  it("trusts a configured LAN origin for mobile sign-in", async () => {
    const previous = process.env.BETTER_AUTH_TRUSTED_ORIGINS;
    process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://192.168.1.50:3000";
    resetEnvCache();
    resetAuthCache();
    try {
      const response = await getAuth().handler(
        new Request(`${baseUrl}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://192.168.1.50:3000" },
          body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
        }),
      );
      expect(response.status).toBe(200);
    } finally {
      if (previous === undefined) delete process.env.BETTER_AUTH_TRUSTED_ORIGINS;
      else process.env.BETTER_AUTH_TRUSTED_ORIGINS = previous;
      resetEnvCache();
      resetAuthCache();
    }
  });
});
