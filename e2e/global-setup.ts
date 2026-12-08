import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { provisionUser } from "../apps/web/src/server/auth-users";
import { getAuth, resetAuthCache } from "../apps/web/src/server/auth";
import { closeDb, getDb, type Database } from "../apps/web/src/server/db/index";
import {
  customers,
  inventoryStock,
  mechanics,
  outletMemberships,
  outlets,
  parts,
  serviceCatalogue,
  users,
  vehicles,
} from "../apps/web/src/server/db/schema";
import {
  E2E_CUSTOMERS,
  E2E_MECHANICS,
  E2E_OUTLETS,
  E2E_PARTS,
  E2E_SERVICES,
  E2E_PASSWORD,
  E2E_USERS,
  type E2eRole,
} from "./support/fixtures";
import { authFile } from "./support/paths";

type StorageCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
};

function parseSetCookie(raw: string, hostname: string): StorageCookie | null {
  const segments = raw.split(";");
  const pair = segments[0]?.trim() ?? "";
  const separator = pair.indexOf("=");
  if (separator <= 0) return null;
  const name = pair.slice(0, separator);
  const value = pair.slice(separator + 1);
  const attributes = new Map<string, string>();
  for (const segment of segments.slice(1)) {
    const trimmed = segment.trim();
    const index = trimmed.indexOf("=");
    const key = (index === -1 ? trimmed : trimmed.slice(0, index)).toLowerCase();
    const attributeValue = index === -1 ? "" : trimmed.slice(index + 1);
    attributes.set(key, attributeValue);
  }

  const rawSameSite = attributes.get("samesite")?.toLowerCase();
  const sameSite = rawSameSite === "strict" ? "Strict" : rawSameSite === "none" ? "None" : "Lax";
  const maxAge = Number(attributes.get("max-age") ?? "NaN");
  const expiresAt = attributes.get("expires");
  const expires = Number.isFinite(maxAge)
    ? Math.floor(Date.now() / 1000) + maxAge
    : expiresAt
      ? Math.floor(Date.parse(expiresAt) / 1000)
      : -1;

  return {
    name,
    value,
    domain: attributes.get("domain") ?? hostname,
    path: attributes.get("path") ?? "/",
    expires,
    httpOnly: attributes.has("httponly"),
    secure: attributes.has("secure"),
    sameSite,
  };
}

async function writeAuthStates(): Promise<void> {
  const auth = getAuth();
  const hostname = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3100").hostname;

  for (const role of Object.keys(E2E_USERS) as E2eRole[]) {
    const user = E2E_USERS[role];
    const result = (await auth.api.signInEmail({
      body: { email: user.email, password: E2E_PASSWORD },
      returnHeaders: true,
    })) as unknown as { headers: Headers };
    const setCookies =
      (result.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    const cookies = setCookies
      .map((cookie) => parseSetCookie(cookie, hostname))
      .filter((cookie): cookie is StorageCookie => cookie !== null);
    if (cookies.length === 0) {
      throw new Error(`No session cookie returned for ${user.email}`);
    }
    const file = authFile(role);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ cookies, origins: [] }), "utf8");
  }
}

async function ensureOutlet(db: Database, outlet: { code: string; name: string }): Promise<string> {
  const [existing] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.code, outlet.code))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(outlets)
    .values({
      code: outlet.code,
      name: outlet.name,
      taxRate: "11.00",
      taxInclusive: false,
      receiptHeader: `${outlet.name} — data sintetis`,
      receiptFooter: "Data uji sintetis.",
    })
    .returning({ id: outlets.id });
  if (!created) throw new Error(`Could not seed outlet ${outlet.code}`);
  return created.id;
}

async function ensureUser(
  db: Database,
  definition: { email: string; name: string; isOwner: boolean },
): Promise<string> {
  const user = await provisionUser({
    email: definition.email,
    name: definition.name,
    password: E2E_PASSWORD,
    isOwner: definition.isOwner,
  });
  if (definition.isOwner && !user.isOwner) {
    await db.update(users).set({ isOwner: true }).where(eq(users.id, user.userId));
  }
  return user.userId;
}

async function ensureMembership(
  db: Database,
  outletId: string,
  userId: string,
  role: "admin" | "cashier" | "mechanic",
): Promise<void> {
  await db.insert(outletMemberships).values({ outletId, userId, role }).onConflictDoNothing();
}

async function ensureMechanic(
  db: Database,
  outletId: string,
  name: string,
  userId?: string,
): Promise<void> {
  const [existing] = await db
    .select({ id: mechanics.id, userId: mechanics.userId })
    .from(mechanics)
    .where(and(eq(mechanics.outletId, outletId), eq(mechanics.name, name)))
    .limit(1);
  if (existing) {
    if (userId && existing.userId !== userId) {
      await db.update(mechanics).set({ userId }).where(eq(mechanics.id, existing.id));
    }
    return;
  }
  await db.insert(mechanics).values({
    outletId,
    name,
    phone: "0800-0000-0199",
    ...(userId ? { userId } : {}),
  });
}

async function ensureCustomer(
  db: Database,
  outletId: string,
  customer: (typeof E2E_CUSTOMERS)["jakarta"] | (typeof E2E_CUSTOMERS)["bandung"],
): Promise<void> {
  const [existing] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.outletId, outletId),
        eq(customers.normalizedPhone, customer.normalizedPhone),
      ),
    )
    .limit(1);
  if (!existing) {
    await db.insert(customers).values({
      outletId,
      name: customer.name,
      phone: customer.phone,
      normalizedPhone: customer.normalizedPhone,
      email: customer.email,
      address: customer.address,
    });
  }

  const [vehicle] = await db
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(
      and(eq(vehicles.outletId, outletId), eq(vehicles.normalizedPlate, customer.normalizedPlate)),
    )
    .limit(1);
  if (vehicle) return;

  const [customerRow] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.outletId, outletId),
        eq(customers.normalizedPhone, customer.normalizedPhone),
      ),
    )
    .limit(1);
  if (!customerRow) return;
  await db.insert(vehicles).values({
    outletId,
    customerId: customerRow.id,
    plateNumber: customer.normalizedPlate,
    normalizedPlate: customer.normalizedPlate,
    make: "Toyota",
    model: "Avanza",
    modelYear: 2019,
    color: "Silver",
    lastOdometer: 85000,
  });
}

async function ensurePart(
  db: Database,
  outletId: string,
  part: (typeof E2E_PARTS)["oil"] | (typeof E2E_PARTS)["filter"],
): Promise<string> {
  const [existing] = await db
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.sku, part.sku))
    .limit(1);
  let partId = existing?.id;
  if (!partId) {
    const [created] = await db
      .insert(parts)
      .values({
        sku: part.sku,
        name: part.name,
        unit: part.unit,
        costPrice: part.costPrice,
        sellingPrice: part.sellingPrice,
      })
      .returning({ id: parts.id });
    if (!created) throw new Error(`Could not seed part ${part.sku}`);
    partId = created.id;
  }

  await db
    .insert(inventoryStock)
    .values({
      outletId,
      partId,
      quantityOnHand: part.onHand,
      minimumQuantity: part.minimum,
    })
    .onConflictDoUpdate({
      target: [inventoryStock.outletId, inventoryStock.partId],
      set: {
        quantityOnHand: part.onHand,
        minimumQuantity: part.minimum,
        updatedAt: new Date(),
      },
    });
  return partId;
}

async function ensureService(
  db: Database,
  service: (typeof E2E_SERVICES)["oil"] | (typeof E2E_SERVICES)["tuneUp"],
): Promise<void> {
  await db
    .insert(serviceCatalogue)
    .values({
      name: service.name,
      defaultPrice: service.defaultPrice,
      sortOrder: service.sortOrder,
      isActive: true,
    })
    .onConflictDoNothing({ target: serviceCatalogue.name });
}

export default async function globalSetup(): Promise<void> {
  const db = getDb();
  try {
    const jakartaId = await ensureOutlet(db, E2E_OUTLETS.jakarta);
    const bandungId = await ensureOutlet(db, E2E_OUTLETS.bandung);

    const ownerId = await ensureUser(db, E2E_USERS.owner);
    const adminId = await ensureUser(db, E2E_USERS.admin);
    const cashierId = await ensureUser(db, E2E_USERS.cashier);
    const mechanicUserId = await ensureUser(db, E2E_USERS.mechanic);

    await ensureMembership(db, jakartaId, adminId, "admin");
    await ensureMembership(db, jakartaId, cashierId, "cashier");
    await ensureMembership(db, bandungId, mechanicUserId, "mechanic");

    await ensureMechanic(db, jakartaId, E2E_MECHANICS.jakarta);
    await ensureMechanic(db, bandungId, E2E_MECHANICS.bandung, mechanicUserId);

    await ensureCustomer(db, jakartaId, E2E_CUSTOMERS.jakarta);
    await ensureCustomer(db, bandungId, E2E_CUSTOMERS.bandung);

    await ensurePart(db, jakartaId, E2E_PARTS.oil);
    await ensurePart(db, jakartaId, E2E_PARTS.filter);

    await ensureService(db, E2E_SERVICES.oil);
    await ensureService(db, E2E_SERVICES.tuneUp);

    if (!ownerId) throw new Error("Owner fixture missing");
    await writeAuthStates();
  } finally {
    resetAuthCache();
    await closeDb();
  }
}
