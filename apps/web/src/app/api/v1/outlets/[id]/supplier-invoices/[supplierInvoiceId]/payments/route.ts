import {
  cursorPaginationSchema,
  recordSupplierPaymentSchema,
  supplierPaymentListResponseSchema,
  supplierPaymentResponseSchema,
} from "@workshop/contracts";
import { apiFailure, ok, okList, readJson, requireActor } from "@/server/http";
import { parseQuery, requireUuidParam } from "@/server/route-helpers";
import { idempotencyHeaders, requireIdempotencyKey } from "@/server/services/idempotency";
import {
  createSupplierPayment,
  listSupplierPaymentsPage,
} from "@/server/services/supplier-payments";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; supplierInvoiceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const { id, supplierInvoiceId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierInvoiceId, "SUPPLIER_INVOICE_NOT_FOUND");
    const query = parseQuery(request, cursorPaginationSchema);
    const page = await listSupplierPaymentsPage(actor, outletId, scopedId, query);
    const parsed = supplierPaymentListResponseSchema.parse(page);
    return okList(parsed.data, parsed.nextCursor);
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const actor = await requireActor(request);
    const idempotencyKey = requireIdempotencyKey(request);
    const { id, supplierInvoiceId } = await context.params;
    const outletId = requireUuidParam(id, "OUTLET_NOT_FOUND");
    const scopedId = requireUuidParam(supplierInvoiceId, "SUPPLIER_INVOICE_NOT_FOUND");
    const input = await readJson(request, recordSupplierPaymentSchema);
    const { value, replayed } = await createSupplierPayment(
      actor,
      outletId,
      scopedId,
      idempotencyKey,
      input,
    );
    const response = ok(
      supplierPaymentResponseSchema.shape.data.parse(value),
      replayed ? 200 : 201,
    );
    for (const [name, headerValue] of Object.entries(idempotencyHeaders(replayed))) {
      response.headers.set(name, headerValue);
    }
    return response;
  } catch (error) {
    return apiFailure(error);
  }
}
