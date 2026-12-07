import { NextResponse } from "next/server";
import { apiFailure, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { renderTransactionReceipt } from "@/server/services/receipts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; transactionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, transactionId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(transactionId, "TRANSACTION_NOT_FOUND");
    const { buffer, filename } = await renderTransactionReceipt(actor, outletId, scopedId);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${filename}"`,
        "content-length": String(buffer.byteLength),
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return apiFailure(error);
  }
}
