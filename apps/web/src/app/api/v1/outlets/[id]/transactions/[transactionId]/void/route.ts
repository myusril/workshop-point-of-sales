import { voidTransactionResponseSchema, voidTransactionSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { voidTransaction } from "@/server/services/payments";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; transactionId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, transactionId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(transactionId, "TRANSACTION_NOT_FOUND");
    const input = await readJson(request, voidTransactionSchema);
    const detail = await voidTransaction(actor, outletId, scopedId, input);
    return ok(voidTransactionResponseSchema.shape.data.parse(detail));
  } catch (error) {
    return apiFailure(error);
  }
}
