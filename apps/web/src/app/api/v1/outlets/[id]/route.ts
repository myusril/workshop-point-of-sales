import {
  deactivateOutletResponseSchema,
  outletDetailResponseSchema,
  updateOutletSchema,
} from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { deactivateOutlet, getOutlet, updateOutlet } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outlet = await getOutlet(actor, requireUuidParam(id, "OUTLET_NOT_FOUND"));
    return ok(outletDetailResponseSchema.shape.data.parse(outlet));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, updateOutletSchema);
    const outlet = await updateOutlet(actor, outletId, input);
    return ok(outletDetailResponseSchema.shape.data.parse(outlet));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const result = await deactivateOutlet(actor, outletId);
    return ok(deactivateOutletResponseSchema.shape.data.parse(result));
  } catch (error) {
    return apiFailure(error);
  }
}
