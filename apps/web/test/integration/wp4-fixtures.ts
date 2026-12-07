import { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { parts, suppliers } from "@/server/db/schema";
import { seedTwoOutlets, type Fixture } from "./wp2-fixtures";

export type Wp4Fixture = Fixture & {
  partOilId: string;
  partFilterId: string;
  partBrakeId: string;
  partInactiveId: string;
  supplierAId: string;
  supplierA2Id: string;
  supplierInactiveAId: string;
  supplierBId: string;
};

export const baseUrl = "http://localhost:3000";

export function wp4Request(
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

let keyCounter = 0;
export function nextKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}-${Date.now()}-${keyCounter}`;
}

export async function seedWp4(): Promise<Wp4Fixture> {
  const fixture = await seedTwoOutlets();
  const db = getDb();

  const partRows = await db
    .insert(parts)
    .values([
      {
        sku: "WP4-OIL",
        name: "Oli WP4",
        unit: "botol",
        costPrice: "65000.00",
        sellingPrice: "95000.00",
      },
      {
        sku: "WP4-FLT",
        name: "Filter WP4",
        unit: "pcs",
        costPrice: "35000.00",
        sellingPrice: "60000.00",
      },
      {
        sku: "WP4-BRK",
        name: "Kampas WP4",
        unit: "set",
        costPrice: "300000.00",
        sellingPrice: "450000.00",
        isActive: false,
      },
      {
        sku: "WP4-OFF",
        name: "Suku Cadang Nonaktif",
        unit: "pcs",
        costPrice: "10000.00",
        sellingPrice: "15000.00",
        isActive: false,
      },
    ])
    .returning({ id: parts.id, sku: parts.sku });
  const bySku = new Map(partRows.map((row) => [row.sku, row.id]));
  const oil = bySku.get("WP4-OIL");
  const filter = bySku.get("WP4-FLT");
  const brake = bySku.get("WP4-BRK");
  const inactivePart = bySku.get("WP4-OFF");
  if (!oil || !filter || !brake || !inactivePart) throw new Error("WP4 part fixture failed");

  const supplierRows = await db
    .insert(suppliers)
    .values([
      {
        outletId: fixture.outletAId,
        name: "Supplier WP4 A",
        contactName: "Kontak A",
        phone: "+62 812 0000 0101",
        email: "supplier.a@example.com",
        address: "Jl. Contoh A No. 1",
        notes: "Kirim pagi",
      },
      { outletId: fixture.outletAId, name: "Supplier WP4 A2" },
      {
        outletId: fixture.outletAId,
        name: "Supplier Nonaktif WP4",
        isActive: false,
      },
      { outletId: fixture.outletBId, name: "Supplier WP4 B" },
    ])
    .returning({ id: suppliers.id, name: suppliers.name, outletId: suppliers.outletId });
  const supplierA = supplierRows.find((row) => row.name === "Supplier WP4 A");
  const supplierA2 = supplierRows.find((row) => row.name === "Supplier WP4 A2");
  const supplierInactive = supplierRows.find((row) => row.name === "Supplier Nonaktif WP4");
  const supplierB = supplierRows.find((row) => row.name === "Supplier WP4 B");
  if (!supplierA || !supplierA2 || !supplierInactive || !supplierB) {
    throw new Error("WP4 supplier fixture failed");
  }

  return {
    ...fixture,
    partOilId: oil,
    partFilterId: filter,
    partBrakeId: brake,
    partInactiveId: inactivePart,
    supplierAId: supplierA.id,
    supplierA2Id: supplierA2.id,
    supplierInactiveAId: supplierInactive.id,
    supplierBId: supplierB.id,
  };
}
