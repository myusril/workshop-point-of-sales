import { outletSummarySchema, uuidSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { notFound } from "@/server/errors";
import { getOutlet } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) throw notFound("OUTLET_NOT_FOUND");
    const outlet = await getOutlet(actor, id);
    return ok(outletSummarySchema.parse(outlet));
  } catch (error) {
    return apiFailure(error);
  }
}
