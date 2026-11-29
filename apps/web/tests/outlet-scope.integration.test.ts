import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { and, asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthContext } from "@workshop-pos/auth";
import type { StaffRole } from "@workshop-pos/contracts";
import type { Database } from "@workshop-pos/db";

import type * as AuthModule from "@workshop-pos/auth";
import type * as CustomerModule from "../app/api/v1/customers/_lib/customer-service";
import type * as DbModule from "@workshop-pos/db";
import type * as ExportModule from "../lib/export-csv";
import type * as OrderModule from "../lib/order-service";
import type * as ReportModule from "../lib/report-service";
import type * as VehicleModule from "../app/api/v1/vehicles/_lib/vehicle-service";

/**
 * P3 two-outlet denial matrix (ADR-0002 §9, DEC-0025).
 *
 * One active outlet is the only read/write scope for customers, vehicles,
 * orders, vehicle history, reports, and CSV read models. A record in another
 * outlet must answer exactly like a missing id, while the attempt is audited
 * without any of that record's data. Repeated denials are throttled from the
 * audit log.
 */

// Exception to static imports: `@workshop-pos/db` reads DATABASE_URL at module
// load time, so these modules are imported dynamically after the test URL is
// final (the same pattern every integration file in this suite uses).
const TEST_DATABASE_URL =
  process.env.INTEGRATION_DATABASE_URL ??
  "postgresql://workshop:workshop@127.0.0.1:55432/workshop_pos_test";
process.env.INTEGRATION_DATABASE_URL = TEST_DATABASE_URL;
process.env.DATABASE_URL = TEST_DATABASE_URL;

const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../../packages/db/drizzle", import.meta.url),
);

function testDatabaseName(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "Integration database URL is not a valid URL (credentials are not echoed)",
    );
  }
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!name.endsWith("_test")) {
    throw new Error(
      `This integration file refuses database "${name}": its name must end with "_test"`,
    );
  }
  return name;
}

const DATABASE_NAME = testDatabaseName(TEST_DATABASE_URL);

const BUSINESS_ID = "c3000000-0000-4000-8000-000000000001";
const OUTLET_A = "c3000000-0000-4000-8000-000000000002";
const OUTLET_B = "c3000000-0000-4000-8000-000000000003";

const OWNER_ID = "p3_owner";
const ADMIN_ID = "p3_admin";
const WRITE_OWNER_ID = "p3_write_owner";
const RATE_OWNER_ID = "p3_rate_owner";
const CASHIER_A_ID = "p3_cashier_a";

const CUSTOMER_A_ID = "c3000000-0000-4000-8000-000000000010";
const CUSTOMER_B_ID = "c3000000-0000-4000-8000-000000000011";
const VEHICLE_A_ID = "c3000000-0000-4000-8000-000000000020";
const VEHICLE_B_ID = "c3000000-0000-4000-8000-000000000021";
const ORDER_A_ID = "c3000000-0000-4000-8000-000000000030";
const ORDER_B_ID = "c3000000-0000-4000-8000-000000000031";

const DATE = "2026-11-27";
const PAID_AT = new Date("2026-11-27T03:00:00.000Z");
const PHONE_A = "081234560001";
const PHONE_B = "081234560002";

let scopeGuard: typeof import("../lib/outlet-scope");

let db: Database;
let pool: Pool;
let tables: typeof DbModule;
let auth: typeof AuthModule;
let customerService: typeof CustomerModule;
let vehicleService: typeof VehicleModule;
let orders: typeof OrderModule;
let reports: typeof ReportModule;
let exporter: typeof ExportModule;

let owner: AuthContext;
let ownerAtB: AuthContext;
let admin: AuthContext;
let writeOwner: AuthContext;
let rateOwner: AuthContext;

function makeContext(
  id: string,
  name: string,
  role: StaffRole,
  outletIds: string[],
  activeOutletId: string | null,
): AuthContext {
  return {
    user: {
      id,
      name,
      email: `${id}@example.com`,
      username: null,
      phone: "081200000099",
      role,
      businessId: BUSINESS_ID,
    },
    method: "web",
    activeOutletId,
    outletIds,
    outlets: outletIds.map((outletId) => ({
      id: outletId,
      name: outletId === OUTLET_B ? "Outlet Cabang" : "Outlet Pusat",
      isActive: true,
    })),
    idleTimeoutMinutes: 30,
    sessionExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
}

async function resetSchema(): Promise<void> {
  const resetPool = new Pool({ connectionString: TEST_DATABASE_URL, max: 1 });
  try {
    await resetPool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
    await resetPool.query("DROP SCHEMA IF EXISTS public CASCADE");
    await resetPool.query("CREATE SCHEMA public");
  } finally {
    await resetPool.end();
  }
}

async function expectRejection(
  run: () => Promise<unknown>,
  code: string,
) {
  try {
    await run();
  } catch (error) {
    if (!auth.isAuthError(error)) throw error;
    expect(error.code).toBe(code);
    return error;
  }
  throw new Error(`Expected the call to fail with ${code} but it resolved`);
}

async function denialRows(entityId: string) {
  return db
    .select()
    .from(tables.auditLog)
    .where(
      and(
        eq(tables.auditLog.action, "rbac.cross_outlet_denied"),
        eq(tables.auditLog.entityId, entityId),
      ),
    )
    .orderBy(asc(tables.auditLog.createdAt));
}

async function actorDenials(actorId: string, entityId: string) {
  return db
    .select()
    .from(tables.auditLog)
    .where(
      and(
        eq(tables.auditLog.action, "rbac.cross_outlet_denied"),
        eq(tables.auditLog.actorId, actorId),
        eq(tables.auditLog.entityId, entityId),
      ),
    );
}

beforeAll(async () => {
  scopeGuard = await import("../lib/outlet-scope");
  tables = await import("@workshop-pos/db");
  auth = await import("@workshop-pos/auth");
  customerService = await import(
    "../app/api/v1/customers/_lib/customer-service"
  );
  vehicleService = await import(
    "../app/api/v1/vehicles/_lib/vehicle-service"
  );
  orders = await import("../lib/order-service");
  reports = await import("../lib/report-service");
  exporter = await import("../lib/export-csv");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");

  await resetSchema();
  const client = tables.createDatabaseClient(TEST_DATABASE_URL);
  db = client.db;
  pool = client.pool;
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  await db.insert(tables.businesses).values({ id: BUSINESS_ID, name: "Bengkel Uji P3" });
  await db.insert(tables.outlets).values([
    { id: OUTLET_A, businessId: BUSINESS_ID, name: "Outlet Pusat" },
    { id: OUTLET_B, businessId: BUSINESS_ID, name: "Outlet Cabang" },
  ]);
  await db.insert(tables.user).values([
    {
      id: OWNER_ID,
      name: "Rina Uji",
      email: "owner.p3@example.com",
      businessId: BUSINESS_ID,
      role: "OWNER",
      phone: "081200000040",
    },
    {
      id: ADMIN_ID,
      name: "Andi Uji",
      email: "admin.p3@example.com",
      businessId: BUSINESS_ID,
      role: "ADMIN",
      phone: "081200000041",
    },
    {
      id: WRITE_OWNER_ID,
      name: "Joko Uji",
      email: "write.owner.p3@example.com",
      businessId: BUSINESS_ID,
      role: "OWNER",
      phone: "081200000044",
    },
    {
      id: RATE_OWNER_ID,
      name: "Sari Uji",
      email: "rate.owner.p3@example.com",
      businessId: BUSINESS_ID,
      role: "OWNER",
      phone: "081200000042",
    },
    {
      id: CASHIER_A_ID,
      name: "Dewi Uji",
      email: "cashier.a.p3@example.com",
      businessId: BUSINESS_ID,
      role: "CASHIER",
      phone: "081200000043",
    },
  ]);
  await db.insert(tables.staffOutlets).values([
    { userId: OWNER_ID, outletId: OUTLET_A },
    { userId: OWNER_ID, outletId: OUTLET_B },
    { userId: ADMIN_ID, outletId: OUTLET_A },
    { userId: ADMIN_ID, outletId: OUTLET_B },
    { userId: WRITE_OWNER_ID, outletId: OUTLET_A },
    { userId: WRITE_OWNER_ID, outletId: OUTLET_B },
    { userId: RATE_OWNER_ID, outletId: OUTLET_A },
    { userId: RATE_OWNER_ID, outletId: OUTLET_B },
    { userId: CASHIER_A_ID, outletId: OUTLET_A },
  ]);

  await db.insert(tables.customers).values([
    {
      id: CUSTOMER_A_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      name: "Budi Pusat",
      phone: PHONE_A,
    },
    {
      id: CUSTOMER_B_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      name: "Siti Cabang",
      phone: PHONE_B,
    },
  ]);
  await db.insert(tables.vehicles).values([
    {
      id: VEHICLE_A_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      customerId: CUSTOMER_A_ID,
      normalizedPlate: "B1234P3A",
      brand: "Honda",
      model: "Beat",
    },
    {
      id: VEHICLE_B_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      customerId: CUSTOMER_B_ID,
      normalizedPlate: "B1234P3A",
      brand: "Honda",
      model: "Beat",
    },
  ]);
  await db.insert(tables.orders).values([
    {
      id: ORDER_A_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_A,
      kind: "SALE",
      status: "PAID",
      customerId: CUSTOMER_A_ID,
      vehicleId: VEHICLE_A_ID,
      orderNumber: "P3-A-1",
      taxRate: 0,
      subtotal: 100_000n,
      discountTotal: 0n,
      taxTotal: 0n,
      total: 100_000n,
      createdBy: OWNER_ID,
      paidAt: PAID_AT,
      createdAt: PAID_AT,
    },
    {
      id: ORDER_B_ID,
      businessId: BUSINESS_ID,
      outletId: OUTLET_B,
      kind: "SALE",
      status: "PAID",
      customerId: CUSTOMER_B_ID,
      vehicleId: VEHICLE_B_ID,
      orderNumber: "P3-B-1",
      taxRate: 0,
      subtotal: 250_000n,
      discountTotal: 0n,
      taxTotal: 0n,
      total: 250_000n,
      createdBy: OWNER_ID,
      paidAt: PAID_AT,
      createdAt: PAID_AT,
    },
  ]);
  await db.insert(tables.payments).values([
    {
      orderId: ORDER_A_ID,
      method: "CASH",
      amount: 100_000n,
      changeAmount: 0n,
      receivedAt: PAID_AT,
      createdBy: OWNER_ID,
    },
    {
      orderId: ORDER_B_ID,
      method: "CASH",
      amount: 250_000n,
      changeAmount: 0n,
      receivedAt: PAID_AT,
      createdBy: OWNER_ID,
    },
  ]);

  owner = makeContext(OWNER_ID, "Rina Uji", "OWNER", [OUTLET_A, OUTLET_B], OUTLET_A);
  ownerAtB = makeContext(OWNER_ID, "Rina Uji", "OWNER", [OUTLET_A, OUTLET_B], OUTLET_B);
  admin = makeContext(ADMIN_ID, "Andi Uji", "ADMIN", [OUTLET_A, OUTLET_B], OUTLET_A);
  writeOwner = makeContext(
    WRITE_OWNER_ID,
    "Joko Uji",
    "OWNER",
    [OUTLET_A, OUTLET_B],
    OUTLET_A,
  );
  rateOwner = makeContext(
    RATE_OWNER_ID,
    "Sari Uji",
    "OWNER",
    [OUTLET_A, OUTLET_B],
    OUTLET_A,
  );
});

afterAll(async () => {
  await pool?.end();
});

beforeEach(() => {
  scopeGuard.resetScopeMissBudget();
});

describe(`P3 outlet denial matrix over ${DATABASE_NAME}`, () => {
  it("lists and searches only the active outlet's customers and vehicles", async () => {
    const customers = await customerService.listCustomers(db, owner, {
      q: "Budi",
      page: 1,
      pageSize: 50,
      sort: "name",
      dir: "asc",
    });
    expect(customers.items.map((item) => item.id)).toEqual([CUSTOMER_A_ID]);
    expect(customers.total).toBe(1);

    const foreignName = await customerService.listCustomers(db, owner, {
      q: "Siti Cabang",
      page: 1,
      pageSize: 50,
      sort: "name",
      dir: "asc",
    });
    expect(foreignName.total).toBe(0);
    expect(foreignName.items).toEqual([]);

    const vehicles = await vehicleService.listVehicles(db, owner, {
      q: "B 1234 P3A",
      page: 1,
      pageSize: 50,
      sort: "plate",
      dir: "asc",
    });
    expect(vehicles.items.map((item) => item.id)).toEqual([VEHICLE_A_ID]);
    expect(vehicles.total).toBe(1);

    const orderList = await orders.listOrders(db, owner, {
      page: 1,
      pageSize: 50,
    });
    expect(orderList.items.map((item) => item.id)).toEqual([ORDER_A_ID]);
    expect(orderList.total).toBe(1);

    const foreignOrderNumber = await orders.listOrders(db, owner, {
      q: "P3-B-1",
      page: 1,
      pageSize: 50,
    });
    expect(foreignOrderNumber.total).toBe(0);
  });

  it("answers the same not-found for absent and other-outlet ids", async () => {
    const customerForeign = await expectRejection(
      () => customerService.getCustomer(db, owner, CUSTOMER_B_ID),
      "NOT_FOUND",
    );
    const customerMissing = await expectRejection(
      () => customerService.getCustomer(db, owner, randomUUID()),
      "NOT_FOUND",
    );
    expect(customerForeign.message).toBe(customerMissing.message);

    const vehicleForeign = await expectRejection(
      () => vehicleService.getVehicle(db, owner, VEHICLE_B_ID),
      "NOT_FOUND",
    );
    const vehicleMissing = await expectRejection(
      () => vehicleService.getVehicle(db, owner, randomUUID()),
      "NOT_FOUND",
    );
    expect(vehicleForeign.message).toBe(vehicleMissing.message);

    const orderForeign = await expectRejection(
      () => orders.getOrderDetail(db, owner, ORDER_B_ID),
      "NOT_FOUND",
    );
    const orderMissing = await expectRejection(
      () => orders.getOrderDetail(db, owner, randomUUID()),
      "NOT_FOUND",
    );
    expect(orderForeign.message).toBe(orderMissing.message);

    // The denial audit carries identifiers only, never the other outlet's data.
    const customerAudit = await denialRows(CUSTOMER_B_ID);
    expect(customerAudit).toHaveLength(1);
    const serialized = JSON.stringify(customerAudit);
    expect(serialized).not.toContain(PHONE_B);
    expect(serialized).not.toContain("Siti Cabang");
    expect(serialized).not.toContain("B1234P3A");

    expect((await denialRows(VEHICLE_B_ID)).length).toBeGreaterThan(0);
    expect((await denialRows(ORDER_B_ID)).length).toBeGreaterThan(0);
  });

  it("keeps Owner and Admin on the active outlet until they switch", async () => {
    await expectRejection(
      () => customerService.getCustomer(db, admin, CUSTOMER_B_ID),
      "NOT_FOUND",
    );
    await expectRejection(
      () => orders.getOrderDetail(db, admin, ORDER_B_ID),
      "NOT_FOUND",
    );

    const switched = await customerService.getCustomer(db, ownerAtB, CUSTOMER_B_ID);
    expect(switched.id).toBe(CUSTOMER_B_ID);
    expect(switched.phone).toBe(PHONE_B);

    const switchedOrder = await orders.getOrderDetail(db, ownerAtB, ORDER_B_ID);
    expect(switchedOrder.item.id).toBe(ORDER_B_ID);
    expect(switchedOrder.item.outletId).toBe(OUTLET_B);
  });

  it("scopes vehicle history to the active outlet and denies a different outlet filter", async () => {
    const historyA = await vehicleService.getVehicleHistory(
      db,
      owner,
      VEHICLE_A_ID,
      { page: 1, pageSize: 10 },
    );
    expect(historyA.total).toBe(1);
    expect(historyA.orders.map((order) => order.id)).toEqual([ORDER_A_ID]);
    expect(historyA.scope).toEqual({
      allOutlets: false,
      outletId: OUTLET_A,
      outletName: "Outlet Pusat",
    });

    const foreignHistory = await expectRejection(
      () =>
        vehicleService.getVehicleHistory(db, owner, VEHICLE_B_ID, {
          page: 1,
          pageSize: 10,
        }),
      "NOT_FOUND",
    );
    const missingHistory = await expectRejection(
      () =>
        vehicleService.getVehicleHistory(db, owner, randomUUID(), {
          page: 1,
          pageSize: 10,
        }),
      "NOT_FOUND",
    );
    expect(foreignHistory.message).toBe(missingHistory.message);

    const otherOutletFilter = await expectRejection(
      () =>
        vehicleService.getVehicleHistory(db, owner, VEHICLE_A_ID, {
          page: 1,
          pageSize: 10,
          outletId: OUTLET_B,
        }),
      "FORBIDDEN",
    );
    expect(otherOutletFilter.message).toBe(auth.CROSS_OUTLET_MESSAGE);

    const switched = await vehicleService.getVehicleHistory(
      db,
      ownerAtB,
      VEHICLE_B_ID,
      { page: 1, pageSize: 10 },
    );
    expect(switched.total).toBe(1);
    expect(switched.orders.map((order) => order.id)).toEqual([ORDER_B_ID]);
  });

  it("scopes reports and CSV read models to the active outlet", async () => {
    const activeReport = await reports.getDailySalesReport(db, owner, {
      from: DATE,
      to: DATE,
    });
    expect(activeReport.outlet.id).toBe(OUTLET_A);
    expect(activeReport.days[0]?.figures.netSales).toBe("100000");

    const switchedReport = await reports.getDailySalesReport(db, ownerAtB, {
      from: DATE,
      to: DATE,
      outletId: OUTLET_B,
    });
    expect(switchedReport.outlet.id).toBe(OUTLET_B);
    expect(switchedReport.days[0]?.figures.netSales).toBe("250000");

    const otherReport = await expectRejection(
      () =>
        reports.getDailySalesReport(db, owner, {
          from: DATE,
          to: DATE,
          outletId: OUTLET_B,
        }),
      "FORBIDDEN",
    );
    expect(otherReport.message).toBe(auth.CROSS_OUTLET_MESSAGE);

    await expectRejection(
      () =>
        exporter.buildReportCsv(db, owner, "daily-sales", {
          from: DATE,
          to: DATE,
          outletId: OUTLET_B,
        }),
      "FORBIDDEN",
    );
    await expectRejection(
      () =>
        exporter.buildLedgerCsv(db, owner, {
          from: DATE,
          to: DATE,
          outletId: OUTLET_B,
        }),
      "FORBIDDEN",
    );

    const ownCsv = await exporter.buildReportCsv(db, owner, "daily-sales", {
      from: DATE,
      to: DATE,
      outletId: OUTLET_A,
    });
    expect(ownCsv.content).toContain("Outlet Pusat");
    expect(ownCsv.content).not.toContain("Outlet Cabang");
    expect(ownCsv.content).toContain("100000");
    expect(ownCsv.content).not.toContain("250000");
  });

  it("rejects cross-outlet writes with no state change and an audit row", async () => {
    await expectRejection(
      () =>
        customerService.updateCustomer(db, writeOwner, CUSTOMER_B_ID, {
          name: "Tidak Boleh",
        }),
      "NOT_FOUND",
    );
    await expectRejection(
      () =>
        vehicleService.updateVehicle(db, writeOwner, VEHICLE_B_ID, {
          brand: "Tidak Boleh",
        }),
      "NOT_FOUND",
    );
    await expectRejection(
      () =>
        customerService.anonymizeCustomer(db, writeOwner, CUSTOMER_B_ID, {
          reason: "Percobaan lintas outlet",
        }),
      "NOT_FOUND",
    );
    await expectRejection(
      () => orders.updateOrderHeader(db, writeOwner, ORDER_B_ID, { notes: "Tidak boleh" }),
      "NOT_FOUND",
    );

    await expectRejection(
      () =>
        orders.createOrder(db, writeOwner, {
          kind: "SALE",
          outletId: OUTLET_B,
          lines: [{ lineType: "PRODUCT", catalogItemId: randomUUID(), quantity: 1 }],
          idempotencyKey: randomUUID(),
        }),
      "FORBIDDEN",
    );
    const foreignCustomer = await expectRejection(
      () =>
        orders.createOrder(db, writeOwner, {
          kind: "SALE",
          customerId: CUSTOMER_B_ID,
          lines: [{ lineType: "PRODUCT", catalogItemId: randomUUID(), quantity: 1 }],
          idempotencyKey: randomUUID(),
        }),
      "VALIDATION_ERROR",
    );
    expect(foreignCustomer.fieldErrors?.customerId?.[0]).toBe(
      "Pelanggan tidak ditemukan.",
    );
    const foreignVehicle = await expectRejection(
      () =>
        orders.createOrder(db, writeOwner, {
          kind: "SERVICE",
          vehicleId: VEHICLE_B_ID,
          lines: [{ lineType: "PRODUCT", catalogItemId: randomUUID(), quantity: 1 }],
          idempotencyKey: randomUUID(),
        }),
      "VALIDATION_ERROR",
    );
    expect(foreignVehicle.fieldErrors?.vehicleId?.[0]).toBe(
      "Kendaraan tidak ditemukan.",
    );

    const [customerB] = await db
      .select({ name: tables.customers.name, anonymizedAt: tables.customers.anonymizedAt })
      .from(tables.customers)
      .where(eq(tables.customers.id, CUSTOMER_B_ID));
    expect(customerB?.name).toBe("Siti Cabang");
    expect(customerB?.anonymizedAt).toBeNull();

    const [vehicleB] = await db
      .select({ brand: tables.vehicles.brand })
      .from(tables.vehicles)
      .where(eq(tables.vehicles.id, VEHICLE_B_ID));
    expect(vehicleB?.brand).toBe("Honda");

    const [orderB] = await db
      .select({ notes: tables.orders.notes })
      .from(tables.orders)
      .where(eq(tables.orders.id, ORDER_B_ID));
    expect(orderB?.notes).toBeNull();

    expect(
      (await actorDenials(WRITE_OWNER_ID, CUSTOMER_B_ID)).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      (await actorDenials(WRITE_OWNER_ID, VEHICLE_B_ID)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      (await actorDenials(WRITE_OWNER_ID, ORDER_B_ID)).length,
    ).toBeGreaterThanOrEqual(1);

    const orderIds = await db
      .select({ id: tables.orders.id })
      .from(tables.orders)
      .orderBy(asc(tables.orders.id));
    expect(orderIds.map((row) => row.id)).toEqual([ORDER_A_ID, ORDER_B_ID]);
  });

  it("rate-limits repeated cross-outlet denials without leaking existence", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expectRejection(
        () => customerService.getCustomer(db, rateOwner, CUSTOMER_B_ID),
        "NOT_FOUND",
      );
    }

    const throttled = await expectRejection(
      () => customerService.getCustomer(db, rateOwner, CUSTOMER_B_ID),
      "RATE_LIMITED",
    );
    expect(throttled.retryAfterSeconds).toBeGreaterThan(0);
    expect(throttled.message).not.toContain("Siti Cabang");
    expect(throttled.message).not.toContain(PHONE_B);

    // The same saturated actor gets 429 for an absent id too, so the throttle
    // is not an existence oracle.
    const throttledAbsent = await expectRejection(
      () => customerService.getCustomer(db, rateOwner, randomUUID()),
      "RATE_LIMITED",
    );
    expect(throttledAbsent.message).toBe(throttled.message);

    const rows = await db
      .select()
      .from(tables.auditLog)
      .where(
        and(
          eq(tables.auditLog.action, "rbac.cross_outlet_denied"),
          eq(tables.auditLog.actorId, RATE_OWNER_ID),
        ),
      );
    expect(rows).toHaveLength(5);
    expect(JSON.stringify(rows)).not.toContain(PHONE_B);
    expect(JSON.stringify(rows)).not.toContain("Siti Cabang");
  });
});
