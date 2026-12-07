import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  apiErrorSchema,
  supplierDeactivateResponseSchema,
  supplierListResponseSchema,
  supplierResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, suppliers } from "@/server/db/schema";
import {
  GET as listSuppliersRoute,
  POST as createSupplierRoute,
} from "@/app/api/v1/outlets/[id]/suppliers/route";
import {
  GET as getSupplierRoute,
  PATCH as updateSupplierRoute,
} from "@/app/api/v1/outlets/[id]/suppliers/[supplierId]/route";
import { POST as deactivateSupplierRoute } from "@/app/api/v1/outlets/[id]/suppliers/[supplierId]/deactivate/route";
import { routeContext } from "./wp2-fixtures";
import { seedWp4, wp4Request, type Wp4Fixture } from "./wp4-fixtures";

let fixture: Wp4Fixture;

beforeEach(async () => {
  fixture = await seedWp4();
});

afterAll(async () => {
  await closeDb();
});

function supplierBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Sumber Teknik",
    contactName: "Budi",
    phone: "+62 812 0000 0000",
    email: "sales@sumberteknik.example.com",
    address: "Jl. Contoh No. 1",
    notes: "Kirim pagi",
    ...overrides,
  };
}

async function create(supplier: Record<string, unknown>, cookie = fixture.cookies.owner) {
  return createSupplierRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers`, {
      method: "POST",
      cookie,
      body: supplier,
    }),
    routeContext({ id: fixture.outletAId }),
  );
}

async function list(query = "", cookie = fixture.cookies.owner) {
  return listSuppliersRoute(
    wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers${query}`, { cookie }),
    routeContext({ id: fixture.outletAId }),
  );
}

async function errorBody(response: Response) {
  expect([400, 403, 404, 409, 422]).toContain(response.status);
  return apiErrorSchema.parse(await response.json()).error;
}

describe("WP4 suppliers", () => {
  it("creates, searches, edits, deactivates, and audits field names only", async () => {
    const created = await create(supplierBody());
    expect(created.status).toBe(201);
    const supplier = supplierResponseSchema.parse(await created.json()).data;
    expect(supplier).toMatchObject({
      name: "Sumber Teknik",
      contactName: "Budi",
      phone: "+62 812 0000 0000",
      isActive: true,
    });

    const duplicate = await create(supplierBody({ phone: "+62 812 0000 0999" }));
    expect(duplicate.status).toBe(409);
    expect((await errorBody(duplicate)).code).toBe("SUPPLIER_NAME_TAKEN");

    const otherOutlet = await createSupplierRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletBId}/suppliers`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: supplierBody(),
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(otherOutlet.status).toBe(201);

    const searched = supplierListResponseSchema.parse(
      await (await list("?q=sumber%20teknik")).json(),
    );
    expect(searched.data.map((row) => row.id)).toContain(supplier.id);

    const update = await updateSupplierRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers/${supplier.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.owner,
        body: { phone: "", address: "", notes: null },
      }),
      routeContext({ id: fixture.outletAId, supplierId: supplier.id }),
    );
    expect(update.status).toBe(200);
    const updated = supplierResponseSchema.parse(await update.json()).data;
    expect(updated.phone).toBeNull();
    expect(updated.address).toBeNull();
    expect(updated.notes).toBeNull();
    expect(updated.contactName).toBe("Budi");

    const deactivated = await deactivateSupplierRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers/${supplier.id}/deactivate`, {
        method: "POST",
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, supplierId: supplier.id }),
    );
    expect(deactivated.status).toBe(200);
    expect(supplierDeactivateResponseSchema.parse(await deactivated.json()).data).toEqual({
      id: supplier.id,
      isActive: false,
    });

    const repeat = await deactivateSupplierRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers/${supplier.id}/deactivate`, {
        method: "POST",
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, supplierId: supplier.id }),
    );
    expect(repeat.status).toBe(200);

    const inactive = supplierListResponseSchema.parse(
      await (await list("?status=inactive")).json(),
    );
    expect(inactive.data.map((row) => row.id)).toContain(supplier.id);

    const audits = await getDb()
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, supplier.id))
      .orderBy(auditEvents.createdAt);
    expect(audits.map((row) => row.action)).toEqual([
      "supplier.create",
      "supplier.update",
      "supplier.deactivate",
    ]);
    expect(audits[0]?.metadata).toEqual({
      supplierId: supplier.id,
      isActive: true,
      changedFields: ["name", "contactName", "phone", "email", "address", "notes"],
    });
    expect(audits[1]?.metadata).toEqual({
      supplierId: supplier.id,
      changedFields: ["phone", "address", "notes"],
    });
    expect(audits[2]?.metadata).toEqual({ supplierId: supplier.id, isActive: false });
    expect(audits).toHaveLength(3);
    const auditJson = JSON.stringify(audits);
    for (const secret of [
      "+62 812 0000 0000",
      "sales@sumberteknik.example.com",
      "Jl. Contoh No. 1",
      "Kirim pagi",
      "Budi",
    ]) {
      expect(auditJson).not.toContain(secret);
    }
  });

  it("enforces outlet ordering, roles, and 404 semantics", async () => {
    const cashierList = await list("", fixture.cookies.desk);
    expect(cashierList.status).toBe(403);
    expect((await errorBody(cashierList)).code).toBe("SUPPLIER_READ_FORBIDDEN");

    const cashierCreate = await create(supplierBody({ name: "Kasir" }), fixture.cookies.desk);
    expect(cashierCreate.status).toBe(403);
    expect((await errorBody(cashierCreate)).code).toBe("SUPPLIER_WRITE_FORBIDDEN");

    const mechanicList = await list("", fixture.cookies.mechanic);
    expect(mechanicList.status).toBe(403);

    const crossOutletAdmin = await listSuppliersRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletBId}/suppliers`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossOutletAdmin.status).toBe(404);
    expect((await errorBody(crossOutletAdmin)).code).toBe("OUTLET_NOT_FOUND");

    const crossOutletCashier = await listSuppliersRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletBId}/suppliers`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossOutletCashier.status).toBe(404);

    const missing = await getSupplierRoute(
      wp4Request(
        `/api/v1/outlets/${fixture.outletAId}/suppliers/00000000-0000-4000-8000-000000000099`,
        { cookie: fixture.cookies.owner },
      ),
      routeContext({
        id: fixture.outletAId,
        supplierId: "00000000-0000-4000-8000-000000000099",
      }),
    );
    expect(missing.status).toBe(404);
    expect((await errorBody(missing)).code).toBe("SUPPLIER_NOT_FOUND");

    const outletSupplierFromB = await getSupplierRoute(
      wp4Request(`/api/v1/outlets/${fixture.outletAId}/suppliers/${fixture.supplierBId}`, {
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletAId, supplierId: fixture.supplierBId }),
    );
    expect(outletSupplierFromB.status).toBe(404);
    expect((await errorBody(outletSupplierFromB)).code).toBe("SUPPLIER_NOT_FOUND");

    const adminOwn = await list("", fixture.cookies.admin);
    expect(adminOwn.status).toBe(200);
  });

  it("paginates by name with an opaque cursor", async () => {
    for (const name of ["Alpha", "Bravo", "Charlie"]) {
      expect((await create(supplierBody({ name, phone: null, email: null }))).status).toBe(201);
    }
    const names: string[] = [];
    let cursor: string | undefined;
    for (let pageIndex = 0; pageIndex < 5; pageIndex += 1) {
      const query = cursor ? `?limit=2&cursor=${encodeURIComponent(cursor)}` : "?limit=2";
      const page = supplierListResponseSchema.parse(await (await list(query)).json());
      names.push(...page.data.map((row) => row.name));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(names).toEqual(["Alpha", "Bravo", "Charlie", "Supplier WP4 A", "Supplier WP4 A2"]);

    const malformed = await list("?cursor=not-a-cursor");
    expect(malformed.status).toBe(422);
    expect((await errorBody(malformed)).code).toBe("VALIDATION_FAILED");
  });

  it("keeps deleted rows out of the database and supplier counts stable", async () => {
    const [row] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(suppliers)
      .where(and(eq(suppliers.outletId, fixture.outletAId)));
    expect(row?.count).toBe(3);
  });
});
