import { purchaseOrderDetailSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getPurchaseOrderDetail } from "@/server/services/purchase-orders";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; purchaseOrderId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, purchaseOrderId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(purchaseOrderId, "PURCHASE_ORDER_NOT_FOUND");
    return ok(
      purchaseOrderDetailSchema.parse(await getPurchaseOrderDetail(actor, outletId, scopedId)),
    );
  } catch (error) {
    return apiFailure(error);
  }
}
