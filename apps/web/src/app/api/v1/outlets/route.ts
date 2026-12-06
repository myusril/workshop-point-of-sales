import { createOutletSchema, outletSummarySchema } from "@workshop/contracts";
import { apiFailure, ok, readJson, requireActor } from "@/server/http";
import { createOutlet, listAccessibleOutlets } from "@/server/services/outlets";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const outlets = await listAccessibleOutlets(actor);
    return ok(outlets.map((outlet) => outletSummarySchema.parse(outlet)));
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
