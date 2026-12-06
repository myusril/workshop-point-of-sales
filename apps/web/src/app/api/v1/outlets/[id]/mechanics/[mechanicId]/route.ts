import { mechanicSchema, updateMechanicSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getMechanic, updateMechanic } from "@/server/services/mechanics";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; mechanicId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, mechanicId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(mechanicId, "MECHANIC_NOT_FOUND");
    return ok(mechanicSchema.parse(await getMechanic(actor, outletId, scopedId)));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, mechanicId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(mechanicId, "MECHANIC_NOT_FOUND");
    const input = await readJson(request, updateMechanicSchema);
    return ok(mechanicSchema.parse(await updateMechanic(actor, outletId, scopedId, input)));
  } catch (error) {
    return apiFailure(error);
  }
}
