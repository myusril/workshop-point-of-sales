import { partSchema, restrictedPartSchema, updatePartSchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { canReadPartFinancialsGlobal, getPart, updatePart } from "@/server/services/parts";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const part = await getPart(actor, requireUuidParam(id, "PART_NOT_FOUND"));
    return ok(
      canReadPartFinancialsGlobal(actor)
        ? partSchema.parse(part)
        : restrictedPartSchema.parse(part),
    );
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const input = await readJson(request, updatePartSchema);
    return ok(
      partSchema.parse(await updatePart(actor, requireUuidParam(id, "PART_NOT_FOUND"), input)),
    );
  } catch (error) {
    return apiFailure(error);
  }
}
