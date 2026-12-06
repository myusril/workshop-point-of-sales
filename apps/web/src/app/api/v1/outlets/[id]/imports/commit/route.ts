import { importCommitResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { commitImport } from "@/server/services/imports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const data = await commitImport(actor, outletId, request);
    return ok(importCommitResponseSchema.shape.data.parse(data));
  } catch (error) {
    return apiFailure(error);
  }
}
