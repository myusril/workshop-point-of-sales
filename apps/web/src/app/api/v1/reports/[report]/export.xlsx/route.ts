import { apiFailure, requireActor, xlsxResponse } from "@/server/http";
import { buildReportExport, recordReportExport } from "@/server/services/reports/export";
import { assertReportRole, parseReportRequest } from "@/server/services/reports";
import { resolveReportScope } from "@/server/services/reports/scope";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ report: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { report } = await context.params;
    const parsed = parseReportRequest(request, report);
    const scope = await resolveReportScope(actor, parsed.query.outletId);
    assertReportRole(actor, parsed.slug, scope);
    const result = await buildReportExport(actor, parsed, scope);
    await recordReportExport(actor, result);
    return xlsxResponse(result.buffer, result.filename);
  } catch (error) {
    return apiFailure(error);
  }
}
