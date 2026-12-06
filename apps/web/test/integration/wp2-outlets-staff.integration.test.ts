import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  apiErrorSchema,
  mechanicListResponseSchema,
  mechanicSchema,
  membershipDeleteResponseSchema,
  membershipListResponseSchema,
  membershipSummarySchema,
  outletDetailResponseSchema,
  outletListResponseSchema,
} from "@workshop/contracts";
import { closeDb, getDb } from "@/server/db";
import { auditEvents, outletMemberships, users } from "@/server/db/schema";
import { GET as listOutlets, POST as createOutletRoute } from "@/app/api/v1/outlets/route";
import {
  DELETE as deactivateOutletRoute,
  GET as getOutletRoute,
  PATCH as updateOutletRoute,
} from "@/app/api/v1/outlets/[id]/route";
import {
  GET as listMembershipsRoute,
  POST as createMembershipRoute,
} from "@/app/api/v1/outlets/[id]/memberships/route";
import {
  DELETE as deleteMembershipRoute,
  PATCH as updateMembershipRoute,
} from "@/app/api/v1/outlets/[id]/memberships/[membershipId]/route";
import {
  GET as listMechanicsRoute,
  POST as createMechanicRoute,
} from "@/app/api/v1/outlets/[id]/mechanics/route";
import {
  GET as getMechanicRoute,
  PATCH as updateMechanicRoute,
} from "@/app/api/v1/outlets/[id]/mechanics/[mechanicId]/route";
import { request, routeContext, seedTwoOutlets, type Fixture } from "./wp2-fixtures";

let fixture: Fixture;

beforeAll(async () => {
  fixture = await seedTwoOutlets();
});

afterAll(async () => {
  await closeDb();
});

async function errorCode(response: Response): Promise<string> {
  return apiErrorSchema.parse(await response.json()).error.code;
}

describe("WP2 outlets and settings", () => {
  it("applies owner settings and admin read rules", async () => {
    const first = await listOutlets(
      request("/api/v1/outlets?limit=1", { cookie: fixture.cookies.owner }),
    );
    expect(first.status).toBe(200);
    const firstPage = outletListResponseSchema.parse(await first.json());
    expect(firstPage.data).toHaveLength(1);
    expect(firstPage.nextCursor).toBeTruthy();

    const second = await listOutlets(
      request(`/api/v1/outlets?limit=1&cursor=${firstPage.nextCursor}`, {
        cookie: fixture.cookies.owner,
      }),
    );
    const secondPage = outletListResponseSchema.parse(await second.json());
    expect(secondPage.data).toHaveLength(1);
    expect(secondPage.data[0]?.id).not.toBe(firstPage.data[0]?.id);

    const detailResponse = await getOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, { cookie: fixture.cookies.admin }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(detailResponse.status).toBe(200);
    const detail = outletDetailResponseSchema.parse(await detailResponse.json());
    expect(detail.data.receiptHeader).toBe("Header A");

    const ownerUpdate = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, {
        method: "PATCH",
        cookie: fixture.cookies.owner,
        body: { name: "Outlet A Baru", taxInclusive: true },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(ownerUpdate.status).toBe(200);
    expect(outletDetailResponseSchema.parse(await ownerUpdate.json()).data.name).toBe(
      "Outlet A Baru",
    );

    const adminUpdate = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { name: "Nope Admin", taxInclusive: true },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(adminUpdate.status).toBe(403);
    expect(await errorCode(adminUpdate)).toBe("OUTLET_SETTINGS_FORBIDDEN");

    const adminCross = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletBId}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { name: "Nope" },
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(adminCross.status).toBe(404);
    expect(await errorCode(adminCross)).toBe("OUTLET_NOT_FOUND");

    const cashierUpdate = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, {
        method: "PATCH",
        cookie: fixture.cookies.desk,
        body: { name: "Nope" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(cashierUpdate.status).toBe(403);
    expect(await errorCode(cashierUpdate)).toBe("OUTLET_SETTINGS_FORBIDDEN");

    const adminCreate = await createOutletRoute(
      request("/api/v1/outlets", {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: { code: "TST-C", name: "Forbidden" },
      }),
    );
    expect(adminCreate.status).toBe(403);
    expect(await errorCode(adminCreate)).toBe("OWNER_REQUIRED");

    const deactivate = await deactivateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletBId}`, {
        method: "DELETE",
        cookie: fixture.cookies.owner,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(deactivate.status).toBe(200);
    expect(await deactivate.json()).toEqual({ data: { id: fixture.outletBId, isActive: false } });

    const afterDeactivate = await getOutletRoute(
      request(`/api/v1/outlets/${fixture.outletBId}`, { cookie: fixture.cookies.owner }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(afterDeactivate.status).toBe(404);

    const cashierList = await listOutlets(
      request("/api/v1/outlets", { cookie: fixture.cookies.desk }),
    );
    expect(outletListResponseSchema.parse(await cashierList.json()).data.map((o) => o.id)).toEqual([
      fixture.outletAId,
    ]);
  });

  it("manages memberships with admin safeguards and immediate revocation", async () => {
    const list = await listMembershipsRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(list.status).toBe(200);
    expect(membershipListResponseSchema.parse(await list.json()).data).toHaveLength(3);

    const crossList = await listMembershipsRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/memberships`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletBId }),
    );
    expect(crossList.status).toBe(404);

    const created = await createMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: { role: "cashier", userId: fixture.extraStaffUserId },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(created.status).toBe(201);
    const createdMembership = membershipSummarySchema.parse((await created.json()).data);
    expect(createdMembership.user.email).toBe("extra.staff@example.com");

    const duplicate = await createMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: { role: "cashier", userId: fixture.extraStaffUserId },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(duplicate.status).toBe(409);
    expect(await errorCode(duplicate)).toBe("MEMBERSHIP_EXISTS");

    const promoteByAdmin = await createMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: { role: "admin", userId: fixture.cashierUserId },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(promoteByAdmin.status).toBe(403);
    expect(await errorCode(promoteByAdmin)).toBe("ADMIN_PROMOTION_FORBIDDEN");

    const selfUpdate = await updateMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships/${fixture.adminMembershipId}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { role: "cashier" },
      }),
      routeContext({ id: fixture.outletAId, membershipId: fixture.adminMembershipId }),
    );
    expect(selfUpdate.status).toBe(403);
    expect(await errorCode(selfUpdate)).toBe("SELF_MEMBERSHIP_FORBIDDEN");

    const ownerPromotes = await updateMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships/${createdMembership.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.owner,
        body: { role: "admin" },
      }),
      routeContext({ id: fixture.outletAId, membershipId: createdMembership.id }),
    );
    expect(ownerPromotes.status).toBe(200);

    const adminTargetsAdmin = await updateMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships/${createdMembership.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { role: "cashier" },
      }),
      routeContext({ id: fixture.outletAId, membershipId: createdMembership.id }),
    );
    expect(adminTargetsAdmin.status).toBe(403);
    expect(await errorCode(adminTargetsAdmin)).toBe("ADMIN_MANAGE_FORBIDDEN");

    const revoked = await deleteMembershipRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/memberships/${fixture.cashierMembershipId}`, {
        method: "DELETE",
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletAId, membershipId: fixture.cashierMembershipId }),
    );
    expect(revoked.status).toBe(200);
    expect(membershipDeleteResponseSchema.parse(await revoked.json()).data.id).toBe(
      fixture.cashierMembershipId,
    );

    const cashierAfterRevoke = await getOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, { cookie: fixture.cookies.desk }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(cashierAfterRevoke.status).toBe(404);

    const [cashierUser] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, fixture.cashierUserId));
    expect(cashierUser).toBeTruthy();

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, "membership.delete"),
          eq(auditEvents.entityId, fixture.cashierMembershipId),
        ),
      )
      .limit(1);
    expect(Object.keys(audit?.metadata ?? {}).sort()).toEqual(["role", "userId"]);
  });

  it("manages mechanics with per-role read scope and deactivation", async () => {
    await getDb()
      .insert(outletMemberships)
      .values({
        outletId: fixture.outletAId,
        userId: fixture.cashierUserId,
        role: "cashier",
      })
      .onConflictDoNothing();
    const created = await createMechanicRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics`, {
        method: "POST",
        cookie: fixture.cookies.admin,
        body: { name: "Mekanik Baru", phone: "0800-0000-0009" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(created.status).toBe(201);
    const mechanic = mechanicSchema.parse((await created.json()).data);

    const cashierCreate = await createMechanicRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics`, {
        method: "POST",
        cookie: fixture.cookies.desk,
        body: { name: "Nope" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(cashierCreate.status).toBe(403);
    expect(await errorCode(cashierCreate)).toBe("MECHANIC_MANAGE_FORBIDDEN");

    const mechanicList = await listMechanicsRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicList.status).toBe(200);
    expect(
      mechanicListResponseSchema.parse(await mechanicList.json()).data.map((row) => row.id),
    ).toEqual([fixture.mechanicAId]);

    const cashierList = await listMechanicsRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics`, {
        cookie: fixture.cookies.desk,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(mechanicListResponseSchema.parse(await cashierList.json()).data).toHaveLength(2);

    const crossOutlet = await getMechanicRoute(
      request(`/api/v1/outlets/${fixture.outletBId}/mechanics/${fixture.mechanicBId}`, {
        cookie: fixture.cookies.mechanic,
      }),
      routeContext({ id: fixture.outletBId, mechanicId: fixture.mechanicBId }),
    );
    expect(crossOutlet.status).toBe(404);
    expect(await errorCode(crossOutlet)).toBe("MECHANIC_NOT_FOUND");

    const linkedUser = await createMechanicRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics`, {
        method: "POST",
        cookie: fixture.cookies.owner,
        body: { name: "Duplicate Link", userId: fixture.mechanicUserId },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(linkedUser.status).toBe(409);
    expect(await errorCode(linkedUser)).toBe("MECHANIC_USER_LINKED");

    const deactivated = await updateMechanicRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics/${mechanic.id}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { isActive: false },
      }),
      routeContext({ id: fixture.outletAId, mechanicId: mechanic.id }),
    );
    expect(deactivated.status).toBe(200);
    expect(mechanicSchema.parse((await deactivated.json()).data).isActive).toBe(false);

    const activeOnly = await listMechanicsRoute(
      request(`/api/v1/outlets/${fixture.outletAId}/mechanics?isActive=true`, {
        cookie: fixture.cookies.admin,
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(
      mechanicListResponseSchema.parse(await activeOnly.json()).data.map((row) => row.id),
    ).not.toContain(mechanic.id);

    const [audit] = await getDb()
      .select({ metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(
        and(eq(auditEvents.action, "mechanic.deactivate"), eq(auditEvents.entityId, mechanic.id)),
      )
      .limit(1);
    expect(audit?.metadata).toEqual({ userId: null });
  });

  it("rejects unknown fields and malformed taxes", async () => {
    const unknown = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { name: "X", code: "NOPE" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(unknown.status).toBe(422);

    const badTax = await updateOutletRoute(
      request(`/api/v1/outlets/${fixture.outletAId}`, {
        method: "PATCH",
        cookie: fixture.cookies.admin,
        body: { taxRate: "101" },
      }),
      routeContext({ id: fixture.outletAId }),
    );
    expect(badTax.status).toBe(422);

    const badCursor = await listOutlets(
      request("/api/v1/outlets?cursor=not-a-cursor", { cookie: fixture.cookies.owner }),
    );
    expect(badCursor.status).toBe(422);
  });
});
