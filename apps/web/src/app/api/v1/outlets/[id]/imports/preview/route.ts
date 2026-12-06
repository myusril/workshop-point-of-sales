import { importPreviewResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { previewImport } from "@/server/services/imports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const data = await previewImport(actor, outletId, request);
    return ok(importPreviewResponseSchema.shape.data.parse(data));
  } catch (error) {
    return apiFailure(error);
  }
}
