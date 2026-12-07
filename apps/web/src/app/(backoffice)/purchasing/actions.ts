"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createGoodsReceiptSchema,
  createPurchaseOrderSchema,
  createSupplierInvoiceSchema,
  createSupplierSchema,
  recordSupplierPaymentSchema,
  updateSupplierSchema,
  uuidSchema,
  type SupplierPaymentResponse,
} from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { actionError, forbiddenAction, unauthorizedAction } from "@/lib/action-error";
import type { ActionFailure, ActionState } from "@/lib/action-result";
import { apiErrorMessage } from "@/lib/api-errors";
import { optionalText, textValue } from "@/lib/form-data";
import { messages } from "@/lib/messages";
import { createPurchaseOrder } from "@/server/services/purchase-orders";
import { createGoodsReceipt } from "@/server/services/receiving";
import { createSupplierInvoice } from "@/server/services/supplier-invoices";
import { createSupplierPayment } from "@/server/services/supplier-payments";
import { createSupplier, deactivateSupplier, updateSupplier } from "@/server/services/suppliers";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

function canUsePurchasing(role: string): boolean {
  return role === "owner" || role === "admin";
}

function failure(code: string): ActionFailure {
  return { status: "error", code, message: apiErrorMessage(code) };
}

function withFieldFailure(result: ActionFailure, field: string): ActionFailure {
  const message = result.message || apiErrorMessage(result.code);
  return { ...result, fieldErrors: { ...result.fieldErrors, [field]: message } };
}

function parseLines(value: string): unknown[] | null {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function createSupplierAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) return forbiddenAction("SUPPLIER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const parsed = createSupplierSchema.safeParse({
    name: textValue(formData, "name"),
    contactName: textValue(formData, "contactName"),
    phone: textValue(formData, "phone"),
    email: textValue(formData, "email"),
    address: textValue(formData, "address"),
    notes: textValue(formData, "notes"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const supplier = await createSupplier(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/purchasing/suppliers");
    return {
      status: "success",
      message: messages.purchasing.suppliers.form.successCreate,
      data: { id: supplier.id },
    };
  } catch (error) {
    const result = actionError(error);
    return result.code === "SUPPLIER_NAME_TAKEN" ? withFieldFailure(result, "name") : result;
  }
}

export async function updateSupplierAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) return forbiddenAction("SUPPLIER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const supplierId = textValue(formData, "supplierId");
  if (!uuidSchema.safeParse(supplierId).success) return failure("SUPPLIER_NOT_FOUND");

  const parsed = updateSupplierSchema.safeParse({
    name: textValue(formData, "name"),
    contactName: textValue(formData, "contactName"),
    phone: textValue(formData, "phone"),
    email: textValue(formData, "email"),
    address: textValue(formData, "address"),
    notes: textValue(formData, "notes"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const supplier = await updateSupplier(
      context.actor,
      context.activeOutlet.id,
      supplierId,
      parsed.data,
    );
    revalidatePath("/purchasing/suppliers");
    revalidatePath(`/purchasing/suppliers/${supplierId}`);
    return {
      status: "success",
      message: messages.purchasing.suppliers.form.successEdit,
      data: { id: supplier.id },
    };
  } catch (error) {
    const result = actionError(error);
    return result.code === "SUPPLIER_NAME_TAKEN" ? withFieldFailure(result, "name") : result;
  }
}

export async function deactivateSupplierAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) return forbiddenAction("SUPPLIER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const supplierId = textValue(formData, "supplierId");
  if (!uuidSchema.safeParse(supplierId).success) return failure("SUPPLIER_NOT_FOUND");

  try {
    const supplier = await deactivateSupplier(context.actor, context.activeOutlet.id, supplierId);
    revalidatePath("/purchasing/suppliers");
    revalidatePath(`/purchasing/suppliers/${supplierId}`);
    return {
      status: "success",
      message: messages.purchasing.suppliers.detail.deactivateSuccess,
      data: { id: supplier.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function createPurchaseOrderAction(
  _previous: ActionState<{ id: string; poNumber: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string; poNumber: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) return forbiddenAction("PURCHASE_ORDER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const rawLines = parseLines(textValue(formData, "lines"));
  if (rawLines === null) {
    return {
      status: "error",
      code: "VALIDATION_FAILED",
      message: messages.errors.validation,
      fieldErrors: { lines: messages.errors.fields.lines },
    };
  }

  const parsed = createPurchaseOrderSchema.safeParse({
    supplierId: textValue(formData, "supplierId"),
    ...(optionalText(formData, "notes") ? { notes: optionalText(formData, "notes") } : {}),
    lines: rawLines,
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const order = await createPurchaseOrder(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/purchasing/purchase-orders");
    revalidatePath("/inventory");
    return {
      status: "success",
      message: messages.purchasing.orders.form.success,
      data: { id: order.id, poNumber: order.poNumber },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function createGoodsReceiptAction(
  _previous: ActionState<{ id: string; receiptNumber: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string; receiptNumber: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) return forbiddenAction("RECEIVING_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const purchaseOrderId = textValue(formData, "purchaseOrderId");
  if (!uuidSchema.safeParse(purchaseOrderId).success) {
    return failure("PURCHASE_ORDER_NOT_FOUND");
  }

  const rawLines = parseLines(textValue(formData, "lines"));
  if (rawLines === null) {
    return {
      status: "error",
      code: "VALIDATION_FAILED",
      message: messages.errors.validation,
      fieldErrors: { lines: messages.errors.fields.lines },
    };
  }

  const parsed = createGoodsReceiptSchema.safeParse({
    ...(optionalText(formData, "notes") ? { notes: optionalText(formData, "notes") } : {}),
    lines: rawLines,
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    await createGoodsReceipt(context.actor, context.activeOutlet.id, purchaseOrderId, parsed.data);
  } catch (error) {
    return actionError(error);
  }

  revalidatePath("/purchasing/purchase-orders");
  revalidatePath("/inventory");
  redirect(`/purchasing/purchase-orders/${purchaseOrderId}?notice=received`);
}

export async function createSupplierInvoiceAction(
  _previous: ActionState<{ id: string; invoiceNumber: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string; invoiceNumber: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) {
    return forbiddenAction("SUPPLIER_INVOICE_WRITE_FORBIDDEN");
  }
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const issuedAt = optionalText(formData, "issuedAt");
  const parsed = createSupplierInvoiceSchema.safeParse({
    supplierId: textValue(formData, "supplierId"),
    purchaseOrderId: textValue(formData, "purchaseOrderId"),
    invoiceNumber: textValue(formData, "invoiceNumber"),
    ...(issuedAt ? { issuedAt } : {}),
    dueDate: textValue(formData, "dueDate"),
    total: textValue(formData, "total"),
    ...(optionalText(formData, "notes") ? { notes: optionalText(formData, "notes") } : {}),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const invoice = await createSupplierInvoice(
      context.actor,
      context.activeOutlet.id,
      parsed.data,
    );
    revalidatePath("/purchasing/payables");
    revalidatePath("/purchasing/aging");
    revalidatePath(`/purchasing/purchase-orders/${parsed.data.purchaseOrderId}`);
    return {
      status: "success",
      message: messages.purchasing.payables.create.success,
      data: { id: invoice.id, invoiceNumber: invoice.invoiceNumber },
    };
  } catch (error) {
    const result = actionError(error);
    return result.code === "SUPPLIER_INVOICE_NUMBER_TAKEN"
      ? withFieldFailure(result, "invoiceNumber")
      : result;
  }
}

export async function recordSupplierPaymentAction(
  _previous: ActionState<SupplierPaymentResponse["data"]>,
  formData: FormData,
): Promise<ActionState<SupplierPaymentResponse["data"]>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!canUsePurchasing(context.role)) {
    return forbiddenAction("SUPPLIER_PAYMENT_WRITE_FORBIDDEN");
  }
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const supplierInvoiceId = textValue(formData, "supplierInvoiceId");
  if (!uuidSchema.safeParse(supplierInvoiceId).success) {
    return failure("SUPPLIER_INVOICE_NOT_FOUND");
  }

  const idempotencyKey = textValue(formData, "idempotencyKey");
  if (idempotencyKey === "") return failure("IDEMPOTENCY_KEY_REQUIRED");
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    return failure("IDEMPOTENCY_KEY_INVALID");
  }

  const reference = optionalText(formData, "reference");
  const parsed = recordSupplierPaymentSchema.safeParse({
    amount: textValue(formData, "amount"),
    method: textValue(formData, "method"),
    ...(reference ? { reference } : {}),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    await createSupplierPayment(
      context.actor,
      context.activeOutlet.id,
      supplierInvoiceId,
      idempotencyKey,
      parsed.data,
    );
  } catch (error) {
    return actionError(error);
  }

  revalidatePath("/purchasing/payables");
  revalidatePath("/purchasing/aging");
  redirect(`/purchasing/payables/${supplierInvoiceId}?notice=payment`);
}
