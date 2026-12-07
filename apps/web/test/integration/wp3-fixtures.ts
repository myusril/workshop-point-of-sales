import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { customers, inventoryStock, parts, stockMovements, vehicles } from "@/server/db/schema";
import { seedTwoOutlets, type Fixture } from "./wp2-fixtures";

export type Wp3Fixture = Fixture & {
  partOilId: string;
  partFilterId: string;
  partBrakeId: string;
  partPrices: { oil: string; filter: string; brake: string };
  customerA1Id: string;
  customerA2Id: string;
  vehicleA1Id: string;
  vehicleA2Id: string;
  customerB1Id: string;
  vehicleB1Id: string;
};

export const baseUrl = "http://localhost:3000";

export function jsonRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    idempotencyKey?: string;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (options.idempotencyKey) headers.set("idempotency-key", options.idempotencyKey);
  return new NextRequest(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

export function idempotencyKey(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

let keyCounter = 0;
export function nextKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}-${Date.now()}-${keyCounter}`;
}

export async function seedWp3(): Promise<Wp3Fixture> {
  const fixture = await seedTwoOutlets();
  const db = getDb();

  const partRows = await db
    .insert(parts)
    .values([
      {
        sku: "WP3-OIL",
        name: "Oli WP3",
        unit: "botol",
        costPrice: "65000.00",
        sellingPrice: "95000.00",
      },
      {
        sku: "WP3-FLT",
        name: "Filter WP3",
        unit: "pcs",
        costPrice: "35000.00",
        sellingPrice: "60000.00",
      },
      {
        sku: "WP3-BRK",
        name: "Kampas WP3",
        unit: "set",
        costPrice: "300000.00",
        sellingPrice: "450000.00",
      },
    ])
    .returning({ id: parts.id, sku: parts.sku });
  const oil = partRows.find((row) => row.sku === "WP3-OIL");
  const filter = partRows.find((row) => row.sku === "WP3-FLT");
  const brake = partRows.find((row) => row.sku === "WP3-BRK");
  if (!oil || !filter || !brake) throw new Error("WP3 parts fixture failed");

  for (const partId of [oil.id, filter.id, brake.id]) {
    await db.insert(inventoryStock).values({
      outletId: fixture.outletAId,
      partId,
      quantityOnHand: "10.000",
      minimumQuantity: "2.000",
    });
    await db.insert(stockMovements).values({
      outletId: fixture.outletAId,
      partId,
      type: "opening",
      quantityDelta: "10.000",
      unitCost: "0.00",
      note: null,
      createdBy: fixture.ownerId,
    });
  }

  const customerRows = await db
    .insert(customers)
    .values([
      {
        outletId: fixture.outletAId,
        name: "Pelanggan WP3",
        phone: "0811-0000-0001",
        normalizedPhone: "081100000001",
        email: "pelanggan.wp3@example.com",
        address: "Jl. Contoh No. 1",
      },
      {
        outletId: fixture.outletAId,
        name: "Pelanggan WP3 Kedua",
        phone: "0811-0000-0002",
        normalizedPhone: "081100000002",
      },
      {
        outletId: fixture.outletBId,
        name: "Pelanggan Outlet B",
        phone: "0811-0000-0003",
        normalizedPhone: "081100000003",
      },
    ])
    .returning({ id: customers.id, outletId: customers.outletId, name: customers.name });
  const customerA1 = customerRows.find((row) => row.name === "Pelanggan WP3");
  const customerA2 = customerRows.find((row) => row.name === "Pelanggan WP3 Kedua");
  const customerB1 = customerRows.find((row) => row.name === "Pelanggan Outlet B");
  if (!customerA1 || !customerA2 || !customerB1) throw new Error("WP3 customer fixture failed");

  const vehicleRows = await db
    .insert(vehicles)
    .values([
      {
        outletId: fixture.outletAId,
        customerId: customerA1.id,
        plateNumber: "B 9001 WP3",
        normalizedPlate: "B9001WP3",
        make: "Toyota",
        model: "Avanza",
        modelYear: 2019,
        color: "Silver",
        lastOdometer: 1000,
      },
      {
        outletId: fixture.outletAId,
        customerId: customerA2.id,
        plateNumber: "B 9002 WP3",
        normalizedPlate: "B9002WP3",
        make: "Honda",
        model: "Brio",
        modelYear: 2021,
        lastOdometer: 2000,
      },
      {
        outletId: fixture.outletBId,
        customerId: customerB1.id,
        plateNumber: "D 9003 WP3",
        normalizedPlate: "D9003WP3",
        make: "Suzuki",
        model: "Ertiga",
        lastOdometer: 3000,
      },
    ])
    .returning({ id: vehicles.id, normalizedPlate: vehicles.normalizedPlate });
  const vehicleA1 = vehicleRows.find((row) => row.normalizedPlate === "B9001WP3");
  const vehicleA2 = vehicleRows.find((row) => row.normalizedPlate === "B9002WP3");
  const vehicleB1 = vehicleRows.find((row) => row.normalizedPlate === "D9003WP3");
  if (!vehicleA1 || !vehicleA2 || !vehicleB1) throw new Error("WP3 vehicle fixture failed");

  return {
    ...fixture,
    partOilId: oil.id,
    partFilterId: filter.id,
    partBrakeId: brake.id,
    partPrices: { oil: "95000.00", filter: "60000.00", brake: "450000.00" },
    customerA1Id: customerA1.id,
    customerA2Id: customerA2.id,
    vehicleA1Id: vehicleA1.id,
    vehicleA2Id: vehicleA2.id,
    customerB1Id: customerB1.id,
    vehicleB1Id: vehicleB1.id,
  };
}

export async function stockOnHand(outletId: string, partId: string): Promise<string> {
  const [row] = await getDb()
    .select({ quantityOnHand: inventoryStock.quantityOnHand })
    .from(inventoryStock)
    .where(and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, partId)))
    .limit(1);
  return row?.quantityOnHand ?? "missing";
}
