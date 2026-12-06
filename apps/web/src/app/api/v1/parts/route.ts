import {
  createPartSchema,
  partListQuerySchema,
  partListResponseSchema,
  partSchema,
  restrictedPartListResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery } from "@/server/route-helpers";
import { canReadPartFinancialsGlobal, createPart, listPartsPage } from "@/server/services/parts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const query = parseQuery(request, partListQuerySchema);
    const page = await listPartsPage(actor, query);
    if (canReadPartFinancialsGlobal(actor)) {
      const parsed = partListResponseSchema.parse(page);
      return okList(parsed.data, parsed.nextCursor);
    }
    const parsed = restrictedPartListResponseSchema.parse(page);
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    const input = await readJson(request, createPartSchema);
    return ok(partSchema.parse(await createPart(actor, input)), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
