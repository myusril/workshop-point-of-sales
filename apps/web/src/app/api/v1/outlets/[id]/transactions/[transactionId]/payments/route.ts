import { createPaymentRequestSchema, paymentCreateResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { idempotencyHeaders, requireIdempotencyKey } from "@/server/services/idempotency";
import { createPayment } from "@/server/services/payments";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; transactionId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const idempotencyKey = requireIdempotencyKey(request);
    const { id, transactionId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(transactionId, "TRANSACTION_NOT_FOUND");
    const input = await readJson(request, createPaymentRequestSchema);
    const { value, replayed } = await createPayment(
      actor,
      outletId,
      scopedId,
      idempotencyKey,
      input,
    );
    const response = ok(paymentCreateResponseSchema.shape.data.parse(value), replayed ? 200 : 201);
    for (const [name, headerValue] of Object.entries(idempotencyHeaders(replayed))) {
      response.headers.set(name, headerValue);
    }
    return response;
  } catch (error) {
    return apiFailure(error);
  }
}
