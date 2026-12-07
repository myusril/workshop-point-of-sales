import { NextResponse } from "next/server";
import { reportResponseSchemas } from "@workshop/contracts";
import { apiFailure, requireActor } from "@/server/http";
import { assertReportRole, getReport, parseReportRequest } from "@/server/services/reports";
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
    const result = await getReport(actor, parsed, scope);
    const body = reportResponseSchemas[parsed.slug].parse(result);
    return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return apiFailure(error);
  }
}
