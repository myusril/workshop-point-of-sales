import { vehicleListQuerySchema, vehicleListResponseSchema } from "@workshop/contracts";
import { apiFailure, okList, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { listCustomerVehiclesPage } from "@/server/services/vehicles";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; customerId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, customerId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(customerId, "CUSTOMER_NOT_FOUND");
    const query = parseQuery(request, vehicleListQuerySchema);
    const parsed = vehicleListResponseSchema.parse(
      await listCustomerVehiclesPage(actor, outletId, scopedId, query),
    );
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}
