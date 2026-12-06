import { stockListQuerySchema, stockListResponseSchema } from "@workshop/contracts";
import { apiFailure, okList, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { listStockPage } from "@/server/services/stock";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, stockListQuerySchema);
    const parsed = stockListResponseSchema.parse(await listStockPage(actor, outletId, query));
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}
