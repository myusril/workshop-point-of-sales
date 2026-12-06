import {
  createVehicleSchema,
  vehicleListQuerySchema,
  vehicleListResponseSchema,
  vehicleSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { createVehicle, listVehiclesPage } from "@/server/services/vehicles";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, vehicleListQuerySchema);
    const parsed = vehicleListResponseSchema.parse(await listVehiclesPage(actor, outletId, query));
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
    const input = await readJson(request, createVehicleSchema);
    return ok(vehicleSchema.parse(await createVehicle(actor, outletId, input)), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
