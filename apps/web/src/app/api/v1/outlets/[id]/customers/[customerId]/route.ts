import {
  customerSchema,
  restrictedCustomerSchema,
  updateCustomerSchema,
} from "@workshop/contracts";
import { canReadCustomerPii } from "@workshop/domain";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getCustomer, updateCustomer } from "@/server/services/customers";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; customerId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, customerId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(customerId, "CUSTOMER_NOT_FOUND");
    const customer = await getCustomer(actor, outletId, scopedId);
    return ok(
      canReadCustomerPii(actor, outletId)
        ? customerSchema.parse(customer)
        : restrictedCustomerSchema.parse(customer),
    );
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, customerId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(customerId, "CUSTOMER_NOT_FOUND");
    const input = await readJson(request, updateCustomerSchema);
    return ok(customerSchema.parse(await updateCustomer(actor, outletId, scopedId, input)));
  } catch (error) {
    return apiFailure(error);
  }
}
