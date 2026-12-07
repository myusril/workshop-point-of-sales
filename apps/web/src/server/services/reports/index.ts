import {
  dailySalesQuerySchema,
  mechanicWorkloadQuerySchema,
  payablesAgingReportQuerySchema,
  reportSlugSchema,
  revenueQuerySchema,
  stockQuerySchema,
  voidLogQuerySchema,
  type DailySalesQuery,
  type DailySalesResponse,
  type MechanicWorkloadQuery,
  type MechanicWorkloadResponse,
  type PayablesAgingReportQuery,
  type PayablesAgingReportResponse,
  type RevenueQuery,
  type RevenueResponse,
  type StockQuery,
  type StockReportResponse,
  type VoidLogQuery,
  type VoidLogResponse,
} from "@workshop/contracts";
import type { Actor } from "@workshop/domain";
import { notFound } from "../../errors";
import { parseQuery } from "../../route-helpers";
import { getDailySalesReport } from "./daily-sales";
import { assertReportRange } from "./date-range";
import { getMechanicWorkloadReport } from "./mechanic-workload";
import { getPayablesAgingReport } from "./payables-aging";
import { assertReportRole, type ReportScope } from "./scope";
import { getStockReport } from "./stock";
import { getRevenueReport } from "./revenue";
import { getVoidLogReport } from "./void-log";

export type ParsedReportRequest =
  | { slug: "daily-sales"; query: DailySalesQuery }
  | { slug: "revenue"; query: RevenueQuery }
  | { slug: "mechanic-workload"; query: MechanicWorkloadQuery }
  | { slug: "stock"; query: StockQuery }
  | { slug: "payables-aging"; query: PayablesAgingReportQuery }
  | { slug: "void-log"; query: VoidLogQuery };

export type ReportResult =
  | DailySalesResponse
  | RevenueResponse
  | MechanicWorkloadResponse
  | StockReportResponse
  | PayablesAgingReportResponse
  | VoidLogResponse;

export function parseReportRequest(request: Request, rawSlug: string): ParsedReportRequest {
  const slug = reportSlugSchema.safeParse(rawSlug);
  if (!slug.success) throw notFound("REPORT_NOT_FOUND");

  switch (slug.data) {
    case "daily-sales": {
      const query = parseQuery(request, dailySalesQuerySchema);
      assertReportRange(query.from, query.to);
      return { slug: slug.data, query };
    }
    case "revenue": {
      const query = parseQuery(request, revenueQuerySchema);
      assertReportRange(query.from, query.to);
      return { slug: slug.data, query };
    }
    case "mechanic-workload": {
      const query = parseQuery(request, mechanicWorkloadQuerySchema);
      assertReportRange(query.from, query.to);
      return { slug: slug.data, query };
    }
    case "stock": {
      const query = parseQuery(request, stockQuerySchema);
      assertReportRange(query.from, query.to);
      return { slug: slug.data, query };
    }
    case "payables-aging":
      return { slug: slug.data, query: parseQuery(request, payablesAgingReportQuerySchema) };
    case "void-log": {
      const query = parseQuery(request, voidLogQuerySchema);
      assertReportRange(query.from, query.to);
      return { slug: slug.data, query };
    }
  }
}

export { assertReportRole, type ReportScope };

export async function getReport(
  actor: Actor,
  request: ParsedReportRequest,
  scope: ReportScope,
): Promise<ReportResult> {
  switch (request.slug) {
    case "daily-sales":
      return { data: await getDailySalesReport(scope, request.query) };
    case "revenue":
      return { data: await getRevenueReport(scope, request.query) };
    case "mechanic-workload":
      return getMechanicWorkloadReport(actor, scope, request.query);
    case "stock":
      return getStockReport(actor, scope, request.query);
    case "payables-aging":
      return getPayablesAgingReport(actor, scope, request.query);
    case "void-log":
      return getVoidLogReport(scope, request.query);
  }
}
