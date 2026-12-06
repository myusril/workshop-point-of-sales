import { listQuerySchema, stockMovementListResponseSchema } from "@workshop/contracts";
import { apiFailure, okList, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { listStockMovementsPage } from "@/server/services/stock";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; partId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, partId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedPartId = requireUuidParam(partId, "PART_NOT_FOUND");
    const query = parseQuery(request, listQuerySchema);
    const parsed = stockMovementListResponseSchema.parse(
      await listStockMovementsPage(actor, outletId, scopedPartId, query),
    );
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}
