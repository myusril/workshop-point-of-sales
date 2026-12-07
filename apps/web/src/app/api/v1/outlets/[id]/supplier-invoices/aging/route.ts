import { NextResponse } from "next/server";
import { agingQuerySchema, agingResponseSchema } from "@workshop/contracts";
import { apiFailure, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { getAgingReport } from "@/server/services/aging";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, agingQuerySchema);
    const parsed = agingResponseSchema.parse(await getAgingReport(actor, outletId, query));
    return NextResponse.json(parsed);
  } catch (error) {
    return apiFailure(error);
  }
}
