import {
  createTransactionSchema,
  transactionCreateResponseSchema,
  transactionListQuerySchema,
  transactionListResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { idempotencyHeaders, requireIdempotencyKey } from "@/server/services/idempotency";
import { createTransaction, listTransactionsPage } from "@/server/services/transactions";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const idempotencyKey = requireIdempotencyKey(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, createTransactionSchema);
    const { detail, replayed } = await createTransaction(actor, outletId, idempotencyKey, input);
    const response = ok(
      transactionCreateResponseSchema.shape.data.parse(detail),
      replayed ? 200 : 201,
    );
    for (const [name, value] of Object.entries(idempotencyHeaders(replayed))) {
      response.headers.set(name, value);
    }
    return response;
  } catch (error) {
    return apiFailure(error);
  }
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, transactionListQuerySchema);
    const parsed = transactionListResponseSchema.parse(
      await listTransactionsPage(actor, outletId, query),
    );
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}
