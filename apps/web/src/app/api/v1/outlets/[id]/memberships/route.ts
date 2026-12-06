import {
  createMembershipSchema,
  membershipListResponseSchema,
  membershipSummarySchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { addOutletMember, listMembershipsPage } from "@/server/services/outlets";
import { listQuerySchema } from "@workshop/contracts";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, listQuerySchema);
    const parsed = membershipListResponseSchema.parse(
      await listMembershipsPage(actor, outletId, query),
    );
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, createMembershipSchema);
    const membership = await addOutletMember(actor, outletId, input);
    return ok(membershipSummarySchema.parse(membership), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
