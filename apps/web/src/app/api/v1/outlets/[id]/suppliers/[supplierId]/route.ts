import { supplierDetailSchema, updateSupplierSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getSupplier, updateSupplier } from "@/server/services/suppliers";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; supplierId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, supplierId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierId, "SUPPLIER_NOT_FOUND");
    return ok(supplierDetailSchema.parse(await getSupplier(actor, outletId, scopedId)));
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, supplierId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierId, "SUPPLIER_NOT_FOUND");
    const input = await readJson(request, updateSupplierSchema);
    return ok(supplierDetailSchema.parse(await updateSupplier(actor, outletId, scopedId, input)));
  } catch (error) {
    return apiFailure(error);
  }
}
