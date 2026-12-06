import {
  createOutletSchema,
  outletListQuerySchema,
  outletListResponseSchema,
  outletSummarySchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery } from "@/server/route-helpers";
import { createOutlet, listOutletsPage } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const query = parseQuery(request, outletListQuerySchema);
    const parsed = outletListResponseSchema.parse(await listOutletsPage(actor, query));
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    const input = await readJson(request, createOutletSchema);
    const outlet = await createOutlet(actor, input);
    return ok(outletSummarySchema.parse(outlet), 201);
  } catch (error) {
    return apiFailure(error);
  }
}
