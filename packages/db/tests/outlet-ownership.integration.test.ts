import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { seedDatabase } from "../src/seed/seed.ts";
import {
  SEED_BUSINESS_ID,
  SEED_CUSTOMER_ID,
  SEED_OUTLET_ID,
  SEED_VEHICLE_ID,
} from "../src/seed/fixtures.ts";
import { customers, orders, outlets, vehicles } from "../src/schema/index.ts";
import {
  closeTestDatabase,
  expectDatabaseError,
  prepareTestDatabase,
  type TestDatabase,
  type TestDatabaseHandle,
} from "./helpers.ts";

/**
 * P1 outlet-ownership constraints (ADR-0002 §4.2, §9):
 * - customers/vehicles carry a NOT NULL outlet_id owned by the tenant outlet;
 * - plate uniqueness is per outlet;
 * - a vehicle/order customer or vehicle reference cannot cross an outlet.
 */
let handle: TestDatabaseHandle;
let db: TestDatabase;

const OTHER_OUTLET_ID = "f1000000-0000-4000-8000-000000000002";
const OTHER_OUTLET_CUSTOMER_ID = "f1000000-0000-4000-8000-000000000003";

beforeAll(async () => {
  handle = await prepareTestDatabase();
  db = handle.db;
  await seedDatabase(db);

  await db.insert(outlets).values({
    id: OTHER_OUTLET_ID,
    businessId: SEED_BUSINESS_ID,
    name: "Outlet Cabang Uji",
  });
  await db.insert(customers).values({
    id: OTHER_OUTLET_CUSTOMER_ID,
    businessId: SEED_BUSINESS_ID,
    outletId: OTHER_OUTLET_ID,
    name: "Pelanggan Cabang",
    phone: "081255550001",
  });
});

afterAll(async () => {
  await closeTestDatabase(handle);
});

describe("outlet ownership constraints", () => {
  it("allows the same normalized plate at two outlets", async () => {
    const [primary] = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.id, SEED_VEHICLE_ID));
    expect(primary?.id).toBe(SEED_VEHICLE_ID);

    const [secondary] = await db
      .insert(vehicles)
      .values({
        id: randomUUID(),
        businessId: SEED_BUSINESS_ID,
        outletId: OTHER_OUTLET_ID,
        customerId: OTHER_OUTLET_CUSTOMER_ID,
        normalizedPlate: "B1234XYZ",
        brand: "Honda",
        model: "Beat 110",
      })
      .returning({ id: vehicles.id });
    expect(secondary?.id).toBeDefined();

    const { rows } = await handle.pool.query<{ count: string }>(
      `select count(*)::text as count
         from public.vehicles
        where normalized_plate = 'B1234XYZ'`,
    );
    expect(rows[0]?.count).toBe("2");
  });

  it("rejects a duplicate plate inside one outlet (23505)", async () => {
    const error = await expectDatabaseError(() =>
      db.insert(vehicles).values({
        businessId: SEED_BUSINESS_ID,
        outletId: SEED_OUTLET_ID,
        customerId: SEED_CUSTOMER_ID,
        normalizedPlate: "B1234XYZ",
        brand: "Honda",
        model: "Beat 110",
      }),
    );
    expect(error.code).toBe("23505");
    expect(error.message).toContain("vehicles_outlet_id_normalized_plate_unique");
  });

  it("rejects a vehicle whose customer belongs to another outlet (23503)", async () => {
    const error = await expectDatabaseError(() =>
      db.insert(vehicles).values({
        businessId: SEED_BUSINESS_ID,
        outletId: SEED_OUTLET_ID,
        customerId: OTHER_OUTLET_CUSTOMER_ID,
        normalizedPlate: "B9000XOU",
        brand: "Honda",
        model: "Beat 110",
      }),
    );
    expect(error.code).toBe("23503");
    expect(error.message).toContain(
      "vehicles_outlet_id_customer_id_customers_fk",
    );
  });

  it("rejects an order customer/vehicle from another outlet (23503)", async () => {
    const base = {
      businessId: SEED_BUSINESS_ID,
      outletId: SEED_OUTLET_ID,
      kind: "SALE" as const,
      taxRate: 11,
      subtotal: 0n,
      discountTotal: 0n,
      taxTotal: 0n,
      total: 0n,
      createdBy: "seed_owner_rina",
    };

    const crossCustomer = await expectDatabaseError(() =>
      db.insert(orders).values({
        ...base,
        customerId: OTHER_OUTLET_CUSTOMER_ID,
      }),
    );
    expect(crossCustomer.code).toBe("23503");
    expect(crossCustomer.message).toContain(
      "orders_outlet_id_customer_id_customers_fk",
    );

    const crossVehicle = await expectDatabaseError(() =>
      db.insert(orders).values({
        ...base,
        outletId: OTHER_OUTLET_ID,
        vehicleId: SEED_VEHICLE_ID,
      }),
    );
    expect(crossVehicle.code).toBe("23503");
    expect(crossVehicle.message).toContain(
      "orders_outlet_id_vehicle_id_vehicles_fk",
    );
  });

  it("keeps a null customer/vehicle reference valid", async () => {
    const [created] = await db
      .insert(orders)
      .values({
        businessId: SEED_BUSINESS_ID,
        outletId: SEED_OUTLET_ID,
        kind: "SALE",
        taxRate: 0,
        subtotal: 0n,
        discountTotal: 0n,
        taxTotal: 0n,
        total: 0n,
        createdBy: "seed_owner_rina",
      })
      .returning({ id: orders.id, customerId: orders.customerId });

    expect(created?.id).toBeDefined();
    expect(created?.customerId).toBeNull();
  });

  it("rejects a customer/vehicle row without an outlet (23502)", async () => {
    const customerWithoutOutlet = await handle.pool
      .query(
        `insert into public.customers (business_id, name, phone)
         values ($1, 'Tanpa Outlet', '081255550002')`,
        [SEED_BUSINESS_ID],
      )
      .then(
        () => null,
        (error: { code?: string }) => error,
      );
    expect(customerWithoutOutlet?.code).toBe("23502");

    const vehicleWithoutOutlet = await handle.pool
      .query(
        `insert into public.vehicles (business_id, customer_id, normalized_plate, brand, model)
         values ($1, $2, 'B0000NOO', 'Honda', 'Beat')`,
        [SEED_BUSINESS_ID, SEED_CUSTOMER_ID],
      )
      .then(
        () => null,
        (error: { code?: string }) => error,
      );
    expect(vehicleWithoutOutlet?.code).toBe("23502");
  });

  it("defines the composite targets and outlet FKs with MATCH SIMPLE/RESTRICT", async () => {
    const { rows } = await handle.pool.query<{
      conname: string;
      contype: string;
      confdeltype: string | null;
      confmatchtype: string | null;
    }>(
      `select conname,
              contype,
              nullif(confdeltype, ' ') as confdeltype,
              nullif(confmatchtype, ' ') as confmatchtype
         from pg_constraint
        where conname in (
          'customers_outlet_id_id_unique',
          'vehicles_outlet_id_id_unique',
          'vehicles_outlet_id_normalized_plate_unique',
          'customers_outlet_id_outlets_id_fk',
          'vehicles_outlet_id_outlets_id_fk',
          'vehicles_outlet_id_customer_id_customers_fk',
          'orders_outlet_id_customer_id_customers_fk',
          'orders_outlet_id_vehicle_id_vehicles_fk'
        )
        order by conname`,
    );

    expect(rows).toEqual([
      { conname: "customers_outlet_id_id_unique", contype: "u", confdeltype: null, confmatchtype: null },
      { conname: "customers_outlet_id_outlets_id_fk", contype: "f", confdeltype: "r", confmatchtype: "s" },
      { conname: "orders_outlet_id_customer_id_customers_fk", contype: "f", confdeltype: "r", confmatchtype: "s" },
      { conname: "orders_outlet_id_vehicle_id_vehicles_fk", contype: "f", confdeltype: "r", confmatchtype: "s" },
      { conname: "vehicles_outlet_id_customer_id_customers_fk", contype: "f", confdeltype: "r", confmatchtype: "s" },
      { conname: "vehicles_outlet_id_id_unique", contype: "u", confdeltype: null, confmatchtype: null },
      { conname: "vehicles_outlet_id_normalized_plate_unique", contype: "u", confdeltype: null, confmatchtype: null },
      { conname: "vehicles_outlet_id_outlets_id_fk", contype: "f", confdeltype: "r", confmatchtype: "s" },
    ]);
  });

  it("restricts deleting an outlet that still owns a customer (23001)", async () => {
    const dedicatedOutletId = randomUUID();
    await db.insert(outlets).values({
      id: dedicatedOutletId,
      businessId: SEED_BUSINESS_ID,
      name: "Outlet Tanpa Riwayat",
    });
    await db.insert(customers).values({
      businessId: SEED_BUSINESS_ID,
      outletId: dedicatedOutletId,
      name: "Pelanggan Outlet Khusus",
      phone: "081255550003",
    });

    const error = await expectDatabaseError(() =>
      db.delete(outlets).where(eq(outlets.id, dedicatedOutletId)),
    );
    expect(error.code).toBe("23001");
    expect(error.message).toContain("customers_outlet_id_outlets_id_fk");
  });
});
