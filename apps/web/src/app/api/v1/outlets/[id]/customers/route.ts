import {
  createCustomerSchema,
  customerListQuerySchema,
  customerListResponseSchema,
  customerSchema,
  restrictedCustomerListResponseSchema,
} from "@workshop/contracts";
import { canReadCustomerPii } from "@workshop/domain";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { createCustomer, listCustomersPage } from "@/server/services/customers";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, customerListQuerySchema);
    const page = await listCustomersPage(actor, outletId, query);
    if (canReadCustomerPii(actor, outletId)) {
      const parsed = customerListResponseSchema.parse(page);
      return okList(parsed.data, parsed.nextCursor);
    }
    const parsed = restrictedCustomerListResponseSchema.parse(page);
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
    const input = await readJson(request, createCustomerSchema);
    return ok(customerSchema.parse(await createCustomer(actor, outletId, input)), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
