import type { ReportScope } from "@workshop/contracts";
import type { Actor } from "@workshop/domain";
import { ApiError } from "@/server/errors";
import { assertReportRole, resolveReportScope } from "@/server/services/reports/scope";
import type { ReportSlug } from "@workshop/domain";

export type ReportGuardResult =
  { ok: true; scope: ReportScope } | { ok: false; status: number; code: string };

export type ReportResult<T> = { ok: true; value: T } | { ok: false; status: number; code: string };

function apiErrorResult(error: unknown): { status: number; code: string } {
  if (error instanceof ApiError) return { status: error.status, code: error.code };
  throw error;
}

/**
 * Server-side page guard: resolves the frozen outlet scope and applies the
 * report × role matrix before any report data is read.
 */
export async function guardReport(
  actor: Actor,
  report: ReportSlug,
  outletIdParam: string,
): Promise<ReportGuardResult> {
  try {
    const scope = await resolveReportScope(actor, outletIdParam);
    assertReportRole(actor, report, scope);
    return { ok: true, scope };
  } catch (error) {
    return { ok: false, ...apiErrorResult(error) };
  }
}

/** Captures report service errors so pages can render inline states. */
export async function loadReport<T>(run: () => Promise<T>): Promise<ReportResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    return { ok: false, ...apiErrorResult(error) };
  }
}
