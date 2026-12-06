import { stockAdjustmentInputSchema, stockAdjustmentResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { adjustStock } from "@/server/services/stock";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, stockAdjustmentInputSchema);
    return ok(
      stockAdjustmentResponseSchema.shape.data.parse(await adjustStock(actor, outletId, input)),
      201,
    );
  } catch (error) {
    return apiFailure(error);
  }
}
