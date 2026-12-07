import {
  mechanicVehicleHistoryResponseSchema,
  vehicleHistoryQuerySchema,
  vehicleHistoryResponseSchema,
} from "@workshop/contracts";
import { apiFailure, okList, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { listVehicleHistoryPage } from "@/server/services/transactions";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; vehicleId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, vehicleId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(vehicleId, "VEHICLE_NOT_FOUND");
    const query = parseQuery(request, vehicleHistoryQuerySchema);
    const page = await listVehicleHistoryPage(actor, outletId, scopedId, query);
    const first = page.data[0];
    if (first && "paymentStatus" in first) {
      const parsed = vehicleHistoryResponseSchema.parse(page);
      return okList(parsed.data, parsed.nextCursor);
    }
    const parsed = mechanicVehicleHistoryResponseSchema.parse(page);
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}
