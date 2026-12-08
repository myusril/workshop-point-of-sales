import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Actor } from "@workshop/domain";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, serviceCatalogue } from "@/server/db/schema";
import {
  createService,
  listActiveServices,
  listServicesForSettings,
  setServiceActive,
  updateService,
} from "@/server/services/service-catalogue";
import { DEMO_SERVICES, ensureDemoServices } from "../../../../scripts/demo-services";
import { seedTwoOutlets, type Fixture } from "./wp2-fixtures";

let fixture: Fixture;
let owner: Actor;
let admin: Actor;
let cashier: Actor;
let mechanic: Actor;

beforeAll(async () => {
  fixture = await seedTwoOutlets();
  owner = { userId: fixture.ownerId, isOwner: true, memberships: [] };
  admin = {
    userId: fixture.adminUserId,
    isOwner: false,
    memberships: [{ outletId: fixture.outletAId, role: "admin" }],
  };
  cashier = {
    userId: fixture.cashierUserId,
    isOwner: false,
    memberships: [{ outletId: fixture.outletAId, role: "cashier" }],
  };
  mechanic = {
    userId: fixture.mechanicUserId,
    isOwner: false,
    memberships: [{ outletId: fixture.outletAId, role: "mechanic" }],
  };
});

afterAll(async () => {
  await closeDb();
});

// Accepted trade-off: an Admin in any outlet can edit this global catalogue
// (Founder-approved; audited with no PII). Parts remain Owner-only.
describe("WP9 service catalogue", () => {
  it("creates trimmed services for Owner and Admin with a create audit", async () => {
    const created = await createService(owner, {
      name: "  Ganti Oli Mesin  ",
      defaultPrice: "250000.00",
      isActive: true,
      sortOrder: 10,
    });
    expect(created).toMatchObject({
      name: "Ganti Oli Mesin",
      defaultPrice: "250000.00",
      isActive: true,
      sortOrder: 10,
    });
    expect(created.createdAt).toBeTruthy();

    const adminCreated = await createService(admin, {
      name: "Servis Rem",
      defaultPrice: "300000.00",
      isActive: true,
      sortOrder: 20,
    });
    expect(adminCreated.name).toBe("Servis Rem");

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata, outletId: auditEvents.outletId })
      .from(auditEvents)
      .where(and(eq(auditEvents.action, "service.create"), eq(auditEvents.entityId, created.id)))
      .limit(1);
    expect(audit?.outletId).toBeNull();
    expect(audit?.metadata).toEqual({
      name: "Ganti Oli Mesin",
      defaultPrice: "250000.00",
      sortOrder: 10,
    });
  });

  it("forbids catalogue writes for Cashier and Mechanic", async () => {
    for (const actor of [cashier, mechanic]) {
      await expect(
        createService(actor, {
          name: `Forbidden ${actor.userId}`,
          defaultPrice: "1000.00",
          isActive: true,
          sortOrder: 0,
        }),
      ).rejects.toMatchObject({ status: 403, code: "SERVICE_MANAGE_FORBIDDEN" });
      await expect(listServicesForSettings(actor)).rejects.toMatchObject({
        status: 403,
        code: "SERVICE_MANAGE_FORBIDDEN",
      });
    }
  });

  it("rejects a duplicate exact name with 409 SERVICE_NAME_TAKEN", async () => {
    await expect(
      createService(admin, {
        name: "Ganti Oli Mesin",
        defaultPrice: "999.00",
        isActive: true,
        sortOrder: 1,
      }),
    ).rejects.toMatchObject({ status: 409, code: "SERVICE_NAME_TAKEN" });
  });

  it("rejects a negative default price at the database boundary", async () => {
    await expect(
      getDb()
        .insert(serviceCatalogue)
        .values({ name: "Harga Negatif Sintetis", defaultPrice: "-1.00" }),
    ).rejects.toThrow();
  });

  it("audits price, label, deactivate, and activate changes without PII", async () => {
    const service = await createService(owner, {
      name: "Tune Up Mesin",
      defaultPrice: "450000.00",
      isActive: true,
      sortOrder: 30,
    });

    const repriced = await updateService(admin, service.id, { defaultPrice: "475000.00" });
    expect(repriced.defaultPrice).toBe("475000.00");

    const relabelled = await updateService(owner, service.id, {
      name: "Tune Up Mesin Lengkap",
      sortOrder: 25,
    });
    expect(relabelled.name).toBe("Tune Up Mesin Lengkap");
    expect(relabelled.sortOrder).toBe(25);

    const deactivated = await setServiceActive(admin, service.id, false);
    expect(deactivated.isActive).toBe(false);
    const activeAfterDeactivate = await listActiveServices(cashier, fixture.outletAId);
    expect(activeAfterDeactivate.map((item) => item.id)).not.toContain(service.id);

    const activated = await setServiceActive(owner, service.id, true);
    expect(activated.isActive).toBe(true);
    const activeAfterActivate = await listActiveServices(cashier, fixture.outletAId);
    expect(activeAfterActivate.map((item) => item.id)).toContain(service.id);

    const audits = await getDb()
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, service.id));
    const byAction = new Map(audits.map((row) => [row.action, row.metadata]));
    expect([...byAction.keys()].sort()).toEqual(
      [
        "service.activate",
        "service.create",
        "service.deactivate",
        "service.price_change",
        "service.update",
      ].sort(),
    );
    expect(byAction.get("service.price_change")).toEqual({ from: "450000.00", to: "475000.00" });
    expect(byAction.get("service.update")).toMatchObject({
      changedFields: ["name", "sortOrder"],
      name: "Tune Up Mesin Lengkap",
      sortOrder: 25,
    });
    expect(byAction.get("service.deactivate")).toEqual({ name: "Tune Up Mesin Lengkap" });
    expect(byAction.get("service.activate")).toEqual({ name: "Tune Up Mesin Lengkap" });

    const serialized = JSON.stringify(audits.map((row) => row.metadata));
    expect(serialized).not.toMatch(/example\.com|0800|phone|email/i);
  });

  it("does not audit a no-op update", async () => {
    const services = await listServicesForSettings(owner);
    const target = services.find((service) => service.name === "Ganti Oli Mesin");
    if (!target) throw new Error("Seeded service missing");

    const before = await getDb()
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, target.id));
    const unchanged = await updateService(owner, target.id, { name: target.name });
    expect(unchanged.updatedAt).toBe(target.updatedAt);
    const after = await getDb()
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(eq(auditEvents.entityId, target.id));
    expect(after).toHaveLength(before.length);
  });

  it("returns only active services ordered by sort order and name for cashiers", async () => {
    await createService(owner, {
      name: "Cek Kaki-Kaki",
      defaultPrice: "200000.00",
      isActive: true,
      sortOrder: 10,
    });
    const inactive = await createService(owner, {
      name: "Servis AC",
      defaultPrice: "350000.00",
      isActive: true,
      sortOrder: 5,
    });
    await setServiceActive(owner, inactive.id, false);

    const active = await listActiveServices(cashier, fixture.outletAId);
    expect(active.every((service) => service.isActive)).toBe(true);
    expect(active.map((service) => service.name)).toEqual([
      "Cek Kaki-Kaki",
      "Ganti Oli Mesin",
      "Servis Rem",
      "Tune Up Mesin Lengkap",
    ]);
    expect(active.map((service) => service.sortOrder)).toEqual([10, 10, 20, 25]);

    const settings = await listServicesForSettings(admin);
    expect(settings.map((service) => service.name)).toContain("Servis AC");
  });

  it("forbids Mechanic reads while Owner can read any outlet", async () => {
    await expect(listActiveServices(mechanic, fixture.outletAId)).rejects.toMatchObject({
      status: 403,
      code: "SERVICE_READ_FORBIDDEN",
    });
    const ownerActive = await listActiveServices(owner, fixture.outletBId);
    expect(ownerActive.length).toBeGreaterThan(0);
  });

  it("adds no transaction service reference or public route", async () => {
    const columns = await getDb().execute(sql`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name in ('service_transactions', 'service_transaction_items')
        and column_name = 'service_id'
    `);
    expect(columns.rows).toHaveLength(0);

    const foreignKeys = await getDb().execute(sql`
      select conname
      from pg_constraint
      where contype = 'f' and confrelid = 'service_catalogue'::regclass
    `);
    expect(foreignKeys.rows).toHaveLength(0);

    expect(existsSync(new URL("../../src/app/api/v1/services", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../../src/app/api/v1/service-catalogue", import.meta.url))).toBe(
      false,
    );
  });

  it("seeds the six synthetic demo services idempotently", async () => {
    const db = getDb();
    await db.delete(serviceCatalogue);
    await ensureDemoServices(db);
    await ensureDemoServices(db);

    const rows = await db
      .select({
        name: serviceCatalogue.name,
        defaultPrice: serviceCatalogue.defaultPrice,
        sortOrder: serviceCatalogue.sortOrder,
      })
      .from(serviceCatalogue)
      .orderBy(asc(serviceCatalogue.sortOrder));
    expect(rows).toHaveLength(DEMO_SERVICES.length);
    expect(rows.map((row) => row.name)).toEqual(DEMO_SERVICES.map((service) => service.name));
    expect(rows.map((row) => row.defaultPrice)).toEqual(
      DEMO_SERVICES.map((service) => service.defaultPrice),
    );
  });
});
