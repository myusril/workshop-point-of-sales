import { stockTransferCreateSchema, stockTransferQuerySchema } from "@workshop-pos/contracts";

import {
  jsonError,
  jsonOk,
  parseJson,
  parseQuery,
  requireApiContext,
} from "@/lib/auth/http";
import { getAuthRuntime } from "@/lib/auth/server";

import {
  createStockTransfer,
  listStockTransfers,
} from "./_lib/transfer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Transfers touching the caller's outlets, newest first. */
export async function GET(request: Request): Promise<Response> {
  try {
    const context = await requireApiContext(request, "manage_stock");
    const query = parseQuery(request, stockTransferQuerySchema);
    return jsonOk(
      await listStockTransfers(getAuthRuntime().db, context, query),
    );
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Posts one atomic transfer. A same-scope replay with identical content
 * returns the original document with status 200 and writes no second ledger
 * pair; a new transfer returns 201.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const context = await requireApiContext(request, "manage_stock");
    const input = await parseJson(request, stockTransferCreateSchema);
    const transfer = await createStockTransfer(
      getAuthRuntime().db,
      context,
      input,
    );
    return jsonOk(transfer, transfer.replayed ? 200 : 201);
  } catch (error) {
    return jsonError(error);
  }
}
