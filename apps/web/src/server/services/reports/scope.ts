import { asc, eq } from "drizzle-orm";
import {
  uuidSchema,
  type ReportScope as ContractReportScope,
  type ReportSlug,
} from "@workshop/contracts";
import { canReadReport, type Actor } from "@workshop/domain";
import { getDb } from "../../db/index";
import { outlets } from "../../db/schema";
import { forbidden, notFound } from "../../errors";
import { resolveActiveOutlet } from "../outlet-scope";

export type ReportScope = ContractReportScope;

/**
 * Resolves the report scope before any role check. Owners may consolidate;
 * every other actor is limited to an outlet they can actively reach.
 */
export async function resolveReportScope(
  actor: Actor,
  outletIdParam: string,
): Promise<ReportScope> {
  if (outletIdParam === "all") {
    if (!actor.isOwner) throw forbidden("REPORT_CONSOLIDATED_FORBIDDEN");
    const rows = await getDb()
      .select({ id: outlets.id, code: outlets.code, name: outlets.name })
      .from(outlets)
      .where(eq(outlets.isActive, true))
      .orderBy(asc(outlets.code), asc(outlets.id));
    if (rows.length === 0) throw notFound("OUTLET_NOT_FOUND");
    return { mode: "consolidated", outlets: rows };
  }

  if (!uuidSchema.safeParse(outletIdParam).success) throw notFound("OUTLET_NOT_FOUND");
  const outlet = await resolveActiveOutlet(actor, outletIdParam);
  return {
    mode: "outlet",
    outlets: [{ id: outlet.id, code: outlet.code, name: outlet.name }],
  };
}

/** Applies the frozen report × role matrix inside the resolved scope. */
export function assertReportRole(actor: Actor, report: ReportSlug, scope: ReportScope): void {
  for (const outlet of scope.outlets) {
    if (!canReadReport(actor, outlet.id, report)) throw forbidden("REPORT_FORBIDDEN");
  }
}
