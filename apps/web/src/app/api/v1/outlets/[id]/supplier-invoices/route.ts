import {
  createSupplierInvoiceSchema,
  supplierInvoiceListQuerySchema,
  supplierInvoiceListResponseSchema,
  supplierInvoiceResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import {
  createSupplierInvoice,
  listSupplierInvoicesPage,
} from "@/server/services/supplier-invoices";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const query = parseQuery(request, supplierInvoiceListQuerySchema);
    const page = await listSupplierInvoicesPage(actor, outletId, query);
    const parsed = supplierInvoiceListResponseSchema.parse(page);
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const input = await readJson(request, createSupplierInvoiceSchema);
    return ok(
      supplierInvoiceResponseSchema.shape.data.parse(
        await createSupplierInvoice(actor, outletId, input),
      ),
      201,
    );
  } catch (error) {
    return apiFailure(error);
  }
}
