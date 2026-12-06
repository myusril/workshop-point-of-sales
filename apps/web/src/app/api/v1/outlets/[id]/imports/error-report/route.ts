import { apiFailure, requireActor, xlsxResponse } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { errorReportForImport } from "@/server/services/imports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const buffer = await errorReportForImport(actor, outletId, request);
    return xlsxResponse(buffer, "laporan-impor-workshop-pos.xlsx");
  } catch (error) {
    return apiFailure(error);
  }
}
