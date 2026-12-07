import {
  createSupplierSchema,
  supplierDetailSchema,
  supplierListQuerySchema,
  supplierListResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { createSupplier, listSuppliersPage } from "@/server/services/suppliers";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, supplierListQuerySchema);
    const page = await listSuppliersPage(actor, outletId, query);
    const parsed = supplierListResponseSchema.parse(page);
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
    const input = await readJson(request, createSupplierSchema);
    return ok(supplierDetailSchema.parse(await createSupplier(actor, outletId, input)), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
