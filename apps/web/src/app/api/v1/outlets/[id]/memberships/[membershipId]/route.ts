import {
  membershipDeleteResponseSchema,
  membershipSummarySchema,
  updateMembershipSchema,
} from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { deleteMembership, updateMembership } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; membershipId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, membershipId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(membershipId, "MEMBERSHIP_NOT_FOUND");
    const input = await readJson(request, updateMembershipSchema);
    const membership = await updateMembership(actor, outletId, scopedId, input);
    return ok(membershipSummarySchema.parse(membership));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, membershipId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(membershipId, "MEMBERSHIP_NOT_FOUND");
    const result = await deleteMembership(actor, outletId, scopedId);
    return ok(membershipDeleteResponseSchema.shape.data.parse(result));
  } catch (error) {
    return apiFailure(error);
  }
}
