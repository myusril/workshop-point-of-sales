import {
  mechanicTransactionDetailResponseSchema,
  transactionDetailResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getTransactionDetail } from "@/server/services/transactions";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; transactionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, transactionId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(transactionId, "TRANSACTION_NOT_FOUND");
    const detail = await getTransactionDetail(actor, outletId, scopedId);
    if ("payments" in detail) {
      return ok(transactionDetailResponseSchema.shape.data.parse(detail));
    }
    return ok(mechanicTransactionDetailResponseSchema.shape.data.parse(detail));
  } catch (error) {
    return apiFailure(error);
  }
}
