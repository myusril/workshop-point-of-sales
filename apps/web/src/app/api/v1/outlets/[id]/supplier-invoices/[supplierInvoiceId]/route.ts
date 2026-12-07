import { supplierInvoiceResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { requireUuidParam } from "@/server/route-helpers";
import { getSupplierInvoiceDetail } from "@/server/services/supplier-invoices";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; supplierInvoiceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, supplierInvoiceId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierInvoiceId, "SUPPLIER_INVOICE_NOT_FOUND");
    return ok(
      supplierInvoiceResponseSchema.shape.data.parse(
        await getSupplierInvoiceDetail(actor, outletId, scopedId),
      ),
    );
  } catch (error) {
    return apiFailure(error);
  }
}
