import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  apiErrorSchema,
  customerListResponseSchema,
  customerResponseSchema,
  restrictedCustomerListResponseSchema,
  restrictedCustomerResponseSchema,
  vehicleListResponseSchema,
  vehicleResponseSchema,
  type Customer,
  type Vehicle,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents } from "@/server/db/schema";
import {
  GET as listCustomersRoute,
  POST as createCustomerRoute,
} from "@/app/api/v1/outlets/[id]/customers/route";
import {
  GET as getCustomerRoute,
  PATCH as updateCustomerRoute,
} from "@/app/api/v1/outlets/[id]/customers/[customerId]/route";
import { GET as customerVehiclesRoute } from "@/app/api/v1/outlets/[id]/customers/[customerId]/vehicles/route";
import {
  GET as listVehiclesRoute,
  POST as createVehicleRoute,
} from "@/app/api/v1/outlets/[id]/vehicles/route";
import {
  GET as getVehicleRoute,
  PATCH as updateVehicleRoute,
} from "@/app/api/v1/outlets/[id]/vehicles/[vehicleId]/route";
import { request, routeContext, seedTwoOutlets, type Fixture } from "./wp2-fixtures";

let fixture: Fixture;
let customerA: Customer;
let vehicleA: Vehicle;

beforeAll(async () => {
  fixture = await seedTwoOutlets();
});

afterAll(async () => {
  await closeDb();
});

async function error(response: Response): Promise<{ code: string; details: unknown }> {
  const parsed = apiErrorSchema.parse(await response.json()).error;
  return { code: parsed.code, details: parsed.details };
}

describe("WP2 customers and vehicles", () => {
  it("normalizes phones, rejects duplicates, and restricts mechanic projections", async () => {
    const created = await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: {
          name: "Budi Santoso",
          phone: "+62 812-3456-7890",
          email: "budi@example.com",
          address: "Jl. Contoh 1",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(created.status).toBe(201);
    customerA = customerResponseSchema.parse(await created.json()).data;
    expect(customerA.phone).toBe("+62 812-3456-7890");
    expect(customerA).not.toHaveProperty("normalizedPhone");

    const duplicate = await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: { name: "Duplikat", phone: "0812.3456.7890" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(duplicate.status).toBe(409);
    const duplicateError = await error(duplicate);
    expect(duplicateError.code).toBe("CUSTOMER_PHONE_TAKEN");
    expect(duplicateError.details).toEqual({ customerId: customerA.id });

    const createdB = await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: { name: "Budi Bandung", phone: "0812-3456-7890" },
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(createdB.status).toBe(201);

    await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: { name: "Siti Aminah", phone: "0812 9876 5432" },
      }),
      routeContext({ id: fixture.outletAId }),
    );

    const byName = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers?q=Budi`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      customerListResponseSchema.parse(await byName.json()).data.map((row) => row.name),
    ).toEqual(["Budi Santoso"]);

    const byPhoneDigits = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers?q=08123456`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      customerListResponseSchema.parse(await byPhoneDigits.json()).data.map((row) => row.id),
    ).toEqual([customerA.id]);

    const page = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers?limit=1`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const parsedPage = customerListResponseSchema.parse(await page.json());
    expect(parsedPage.data).toHaveLength(1);
    expect(parsedPage.nextCursor).toBeTruthy();

    const mechanicList = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const restricted = restrictedCustomerListResponseSchema.parse(await mechanicList.json());
    expect(restricted.data).toHaveLength(2);
    expect(restricted.data[0]).not.toHaveProperty("phone");
    expect(restricted.data[0]).not.toHaveProperty("email");

    const mechanicPhoneSearch = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers?q=081234567890`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    const phoneSearch = restrictedCustomerListResponseSchema.parse(
      await mechanicPhoneSearch.json(),
    );
    expect(phoneSearch.data).toHaveLength(0);

    const mechanicDetail = await getCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers/${customerA.id}`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId, customerId: customerA.id }),
    );
    const restrictedDetail = restrictedCustomerResponseSchema.parse(await mechanicDetail.json());
    expect(restrictedDetail.data).toEqual({
      id: customerA.id,
      outletId: fixture.outletAId,
      name: "Budi Santoso",
    });

    const mechanicCreate = await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.mechanic,
        body: { name: "Nope", phone: "081200000000" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicCreate.status).toBe(403);
    expect((await error(mechanicCreate)).code).toBe("CUSTOMER_WRITE_FORBIDDEN");

    const crossList = await listCustomersRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/customers`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossList.status).toBe(404);

    const crossItem = await getCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/customers/${customerA.id}`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId, customerId: customerA.id }),
    );
    expect(crossItem.status).toBe(404);
    expect((await error(crossItem)).code).toBe("CUSTOMER_NOT_FOUND");

    const updated = await updateCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers/${customerA.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { address: "Jl. Baru 2" },
      }),
      routeContext({ id: fixture.outletAId, customerId: customerA.id }),
    );
    expect(updated.status).toBe(200);
    expect(customerResponseSchema.parse(await updated.json()).data.address).toBe("Jl. Baru 2");

    const phoneTaken = await updateCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers/${customerA.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { phone: "0812 9876 5432" },
      }),
      routeContext({ id: fixture.outletAId, customerId: customerA.id }),
    );
    expect(phoneTaken.status).toBe(409);

    const badPhone = await createCustomerRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: { name: "Bad", phone: "0812/3456" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(badPhone.status).toBe(422);
    expect((await error(badPhone)).code).toBe("VALIDATION_FAILED");
  });

  it("links vehicles to customers, normalizes plates, and enforces scoping", async () => {
    const created = await createVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: {
          customerId: customerA.id,
          plateNumber: "b 1234 abc",
          make: "Toyota",
          model: "Avanza",
          modelYear: 2020,
          color: "Hitam",
          vin: "MHF00000000000001",
          lastOdometer: 12000,
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(created.status).toBe(201);
    vehicleA = vehicleResponseSchema.parse(await created.json()).data;
    expect(vehicleA.plateNumber).toBe("B1234ABC");
    expect(vehicleA.customer).toEqual({ id: customerA.id, name: "Budi Santoso" });

    const duplicate = await createVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: { customerId: customerA.id, plateNumber: "B-1234-ABC" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(duplicate.status).toBe(409);
    const duplicateError = await error(duplicate);
    expect(duplicateError.code).toBe("VEHICLE_PLATE_TAKEN");
    expect(duplicateError.details).toEqual({ vehicleId: vehicleA.id });

    const missingCustomer = await createVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: {
          customerId: "00000000-0000-4000-8000-000000000000",
          plateNumber: "B 9999 XYZ",
        },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(missingCustomer.status).toBe(404);
    expect((await error(missingCustomer)).code).toBe("CUSTOMER_NOT_FOUND");

    const mechanicCreate = await createVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles`, {
        method: "POST",
        cookie: fixture.cookies.mechanic,
        body: { customerId: customerA.id, plateNumber: "B 8888 NOP" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicCreate.status).toBe(403);
    expect((await error(mechanicCreate)).code).toBe("VEHICLE_WRITE_FORBIDDEN");

    const customerVehicles = await customerVehiclesRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/customers/${customerA.id}/vehicles`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId, customerId: customerA.id }),
    );
    expect(
      vehicleListResponseSchema.parse(await customerVehicles.json()).data.map((row) => row.id),
    ).toEqual([vehicleA.id]);

    const detail = await getVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles/${vehicleA.id}`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId, vehicleId: vehicleA.id }),
    );
    expect(vehicleResponseSchema.parse(await detail.json()).data.customer.name).toBe(
      "Budi Santoso",
    );

    const search = await listVehiclesRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles?q=1234`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(vehicleListResponseSchema.parse(await search.json()).data.map((row) => row.id)).toEqual([
      vehicleA.id,
    ]);

    const crossItem = await getVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/vehicles/${vehicleA.id}`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId, vehicleId: vehicleA.id }),
    );
    expect(crossItem.status).toBe(404);
    expect((await error(crossItem)).code).toBe("VEHICLE_NOT_FOUND");

    const reassign = await updateVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles/${vehicleA.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.desk,
        body: { customerId: customerA.id },
      }),
      routeContext({ id: fixture.outletAId, vehicleId: vehicleA.id }),
    );
    expect(reassign.status).toBe(422);

    const updated = await updateVehicleRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/vehicles/${vehicleA.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.desk,
        body: { lastOdometer: 13000, color: null },
      }),
      routeContext({ id: fixture.outletAId, vehicleId: vehicleA.id }),
    );
    expect(updated.status).toBe(200);
    const updatedVehicle = vehicleResponseSchema.parse(await updated.json()).data;
    expect(updatedVehicle.lastOdometer).toBe(13000);
    expect(updatedVehicle.color).toBeNull();
  });

  it("keeps audit metadata free of customer and vehicle PII", async () => {
    const rows = await getDb()
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.entityType, "customer"), eq(auditEvents.entityId, customerA.id)));
    const vehicleRows = await getDb()
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.entityType, "vehicle"), eq(auditEvents.entityId, vehicleA.id)));
    const serialized = JSON.stringify([...rows, ...vehicleRows]);
    expect(serialized).not.toContain("Budi");
    expect(serialized).not.toContain("0812");
    expect(serialized).not.toContain("B1234ABC");
    expect(serialized).not.toContain("Jl.");
    expect(rows.map((row) => row.action).sort()).toEqual(["customer.create", "customer.update"]);
    expect(vehicleRows.map((row) => row.action).sort()).toEqual([
      "vehicle.create",
      "vehicle.update",
    ]);
  });
});
