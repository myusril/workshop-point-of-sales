import {
  createMechanicSchema,
  mechanicListQuerySchema,
  mechanicListResponseSchema,
  mechanicSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { createMechanic, listMechanicsPage } from "@/server/services/mechanics";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, mechanicListQuerySchema);
    const parsed = mechanicListResponseSchema.parse(
      await listMechanicsPage(actor, outletId, query),
    );
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, createMechanicSchema);
    const mechanic = await createMechanic(actor, outletId, input);
    return ok(mechanicSchema.parse(mechanic), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
