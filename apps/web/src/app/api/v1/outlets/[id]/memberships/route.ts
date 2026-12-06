import { createMembershipSchema, membershipResponseSchema, uuidSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { notFound } from "@/server/errors";
import { addOutletMember } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) throw notFound("OUTLET_NOT_FOUND");
    const input = await readJson(request, createMembershipSchema);
    const membership = await addOutletMember(actor, id, input);
    return ok(membershipResponseSchema.shape.data.parse(membership), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
