import { updateVehicleSchema, vehicleSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getVehicle, updateVehicle } from "@/server/services/vehicles";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; vehicleId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, vehicleId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(vehicleId, "VEHICLE_NOT_FOUND");
    return ok(vehicleSchema.parse(await getVehicle(actor, outletId, scopedId)));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, vehicleId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(vehicleId, "VEHICLE_NOT_FOUND");
    const input = await readJson(request, updateVehicleSchema);
    return ok(vehicleSchema.parse(await updateVehicle(actor, outletId, scopedId, input)));
  } catch (error) {
    return apiFailure(error);
  }
}
