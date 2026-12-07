import { supplierDeactivateResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { deactivateSupplier } from "@/server/services/suppliers";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; supplierId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, supplierId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierId, "SUPPLIER_NOT_FOUND");
    const result = await deactivateSupplier(actor, outletId, scopedId);
    return ok(supplierDeactivateResponseSchema.shape.data.parse(result));
  } catch (error) {
    return apiFailure(error);
  }
}
