import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { NextRequest } from "next/server";
import { getAuth } from "@/server/auth";
import { provisionUser } from "@/server/auth-users";
import { getDb } from "@/server/db";
import { mechanics, outletMemberships, outlets, users } from "@/server/db/schema";

process.env.BETTER_AUTH_SECRET ??= "test-only-secret-value-0123456789abcdef";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
process.env.LOG_LEVEL = "error";

export const baseUrl = "http://localhost:3000";
export const ownerEmail = "owner@example.com";
export const ownerPassword = "test-owner-password-2026";
export const adminEmail = "admin.a@example.com";
export const adminPassword = "test-admin-password-2026";
export const cashierEmail = "cashier.a@example.com";
export const cashierPassword = "test-cashier-password-2026";
export const mechanicEmail = "mechanic.a@example.com";
export const mechanicPassword = "test-mechanic-password-2026";
export const extraStaffEmail = "extra.staff@example.com";
export const extraStaffPassword = "test-extra-password-2026";

export type Fixture = {
  ownerId: string;
  adminUserId: string;
  cashierUserId: string;
  mechanicUserId: string;
  extraStaffUserId: string;
  outletAId: string;
  outletBId: string;
  adminMembershipId: string;
  cashierMembershipId: string;
  mechanicMembershipId: string;
  mechanicAId: string;
  mechanicBId: string;
  cookies: {
    owner: string;
    admin: string;
    desk: string;
    mechanic: string;
  };
};

export function request(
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

export function uploadRequest(path: string, cookie: string, file: File): NextRequest {
  const form = new FormData();
  form.set("file", file);
  return new NextRequest(`${baseUrl}${path}`, {
    method: "POST",
    headers: new Headers({ cookie }),
    body: form,
  });
}

export function routeContext<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

export async function signIn(email: string, password: string): Promise<string> {
  const response = await getAuth().handler(
    new Request(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    }),
  );
  if (response.status !== 200) throw new Error(`Sign-in failed for ${email}`);
  const cookies = response.headers.getSetCookie();
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

export async function resetDatabase(): Promise<void> {
  await migrate(getDb(), {
    migrationsFolder: fileURLToPath(new URL("../../../../drizzle", import.meta.url)),
  });
  await getDb().execute(sql`
    TRUNCATE TABLE
      users, sessions, accounts, verifications,
      outlets, outlet_memberships, mechanics, customers, vehicles,
      parts, inventory_stock, stock_movements,
      service_catalogue,
      service_transactions, service_transaction_items, payments,
      document_sequences, suppliers, purchase_orders, purchase_order_lines,
      goods_receipts, goods_receipt_lines, supplier_invoices, supplier_payments,
      audit_events, import_jobs, idempotency_keys
    RESTART IDENTITY CASCADE
  `);
}

export async function seedTwoOutlets(): Promise<Fixture> {
  await resetDatabase();
  const owner = await provisionUser({
    email: ownerEmail,
    name: "Test Owner",
    password: ownerPassword,
    isOwner: true,
  });
  const admin = await provisionUser({
    email: adminEmail,
    name: "Test Admin",
    password: adminPassword,
  });
  const cashier = await provisionUser({
    email: cashierEmail,
    name: "Test Cashier",
    password: cashierPassword,
  });
  const mechanic = await provisionUser({
    email: mechanicEmail,
    name: "Test Mechanic",
    password: mechanicPassword,
  });
  const extra = await provisionUser({
    email: extraStaffEmail,
    name: "Test Extra Staff",
    password: extraStaffPassword,
  });

  const db = getDb();
  const [outletA] = await db
    .insert(outlets)
    .values({
      code: "TST-A",
      name: "Outlet A",
      taxRate: "11.00",
      receiptHeader: "Header A",
      receiptFooter: "Footer A",
    })
    .returning({ id: outlets.id });
  const [outletB] = await db
    .insert(outlets)
    .values({ code: "TST-B", name: "Outlet B", taxRate: "11.00" })
    .returning({ id: outlets.id });
  if (!outletA || !outletB) throw new Error("Outlet fixture failed");

  const [adminMembership] = await db
    .insert(outletMemberships)
    .values({ outletId: outletA.id, userId: admin.userId, role: "admin" })
    .returning({ id: outletMemberships.id });
  const [cashierMembership] = await db
    .insert(outletMemberships)
    .values({ outletId: outletA.id, userId: cashier.userId, role: "cashier" })
    .returning({ id: outletMemberships.id });
  const [mechanicMembership] = await db
    .insert(outletMemberships)
    .values({ outletId: outletA.id, userId: mechanic.userId, role: "mechanic" })
    .returning({ id: outletMemberships.id });
  if (!adminMembership || !cashierMembership || !mechanicMembership) {
    throw new Error("Membership fixture failed");
  }

  const [mechanicA] = await db
    .insert(mechanics)
    .values({
      outletId: outletA.id,
      userId: mechanic.userId,
      name: "Mekanik A",
      phone: "0800-0000-0001",
    })
    .returning({ id: mechanics.id });
  const [mechanicB] = await db
    .insert(mechanics)
    .values({ outletId: outletB.id, name: "Mekanik B", phone: "0800-0000-0002" })
    .returning({ id: mechanics.id });
  if (!mechanicA || !mechanicB) throw new Error("Mechanic fixture failed");

  return {
    ownerId: owner.userId,
    adminUserId: admin.userId,
    cashierUserId: cashier.userId,
    mechanicUserId: mechanic.userId,
    extraStaffUserId: extra.userId,
    outletAId: outletA.id,
    outletBId: outletB.id,
    adminMembershipId: adminMembership.id,
    cashierMembershipId: cashierMembership.id,
    mechanicMembershipId: mechanicMembership.id,
    mechanicAId: mechanicA.id,
    mechanicBId: mechanicB.id,
    cookies: {
      owner: await signIn(ownerEmail, ownerPassword),
      admin: await signIn(adminEmail, adminPassword),
      desk: await signIn(cashierEmail, cashierPassword),
      mechanic: await signIn(mechanicEmail, mechanicPassword),
    },
  };
}

export async function findUserByEmail(email: string) {
  const [row] = await getDb()
    .select({ id: users.id, isOwner: users.isOwner })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return row;
}
