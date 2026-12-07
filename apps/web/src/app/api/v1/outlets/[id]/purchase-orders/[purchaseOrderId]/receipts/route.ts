import {
  createGoodsReceiptSchema,
  cursorPaginationSchema,
  goodsReceiptDetailSchema,
  goodsReceiptListResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { createGoodsReceipt, listGoodsReceiptsPage } from "@/server/services/receiving";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; purchaseOrderId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, purchaseOrderId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(purchaseOrderId, "PURCHASE_ORDER_NOT_FOUND");
    const query = parseQuery(request, cursorPaginationSchema);
    const page = await listGoodsReceiptsPage(actor, outletId, scopedId, query);
    const parsed = goodsReceiptListResponseSchema.parse(page);
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, purchaseOrderId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(purchaseOrderId, "PURCHASE_ORDER_NOT_FOUND");
    const input = await readJson(request, createGoodsReceiptSchema);
    return ok(
      goodsReceiptDetailSchema.parse(await createGoodsReceipt(actor, outletId, scopedId, input)),
      201,
    );
  } catch (error) {
    return apiFailure(error);
  }
}
