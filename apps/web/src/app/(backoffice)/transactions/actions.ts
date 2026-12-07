"use server";

import { z } from "zod";
import {
  createPaymentRequestSchema,
  createTransactionSchema,
  moneySchema,
  overrideReasonCodeSchema,
  positiveQuantitySchema,
  uuidSchema,
  voidTransactionSchema,
  type PaymentCreateResponse,
  type StockRow,
} from "@workshop/contracts";
import {
  canCreateTransaction,
  canRecordTransactionPayment,
  canVoidTransaction,
  calculateTransactionTotals,
  formatMoney,
  parseMoney,
  parseQuantity,
} from "@workshop/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { actionError, forbiddenAction, unauthorizedAction } from "@/lib/action-error";
import { apiErrorMessage } from "@/lib/api-errors";
import type { ActionFailure, ActionState } from "@/lib/action-result";
import { intValue, optionalText, textValue } from "@/lib/form-data";
import { messages } from "@/lib/messages";
import { createPayment, voidTransaction } from "@/server/services/payments";
import { createTransaction } from "@/server/services/transactions";
import { listCustomersPage } from "@/server/services/customers";
import { listStockPage } from "@/server/services/stock";
import { listCustomerVehiclesPage } from "@/server/services/vehicles";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

const previewItemsSchema = z
  .array(
    z.discriminatedUnion("lineType", [
      z
        .object({
          lineType: z.literal("labour"),
          description: z.string().max(200).optional(),
          quantity: positiveQuantitySchema,
          unitPrice: moneySchema,
          discountAmount: moneySchema.default("0.00"),
          mechanicId: uuidSchema.optional(),
          overrideReasonCode: overrideReasonCodeSchema.optional(),
        })
        .strict(),
      z
        .object({
          lineType: z.literal("part"),
          partId: uuidSchema,
          quantity: positiveQuantitySchema,
          unitPrice: moneySchema,
          discountAmount: moneySchema.default("0.00"),
          overrideReasonCode: overrideReasonCodeSchema.optional(),
        })
        .strict(),
    ]),
  )
  .min(1)
  .max(100);

const previewInputSchema = z.object({
  items: previewItemsSchema,
  discountAmount: moneySchema.default("0.00"),
});

export type CustomerOption = { id: string; name: string; phone: string };
export type VehicleOption = {
  id: string;
  plateNumber: string;
  make: string | null;
  model: string | null;
  modelYear: number | null;
  lastOdometer: number | null;
};
export type PreviewTotals = {
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  taxRate: string;
  taxInclusive: boolean;
  lines: { gross: string; discount: string; total: string }[];
};

function failure(code: string): ActionFailure {
  return { status: "error", code, message: apiErrorMessage(code) };
}

function validIdempotencyKey(key: string): ActionFailure | null {
  if (key === "") return failure("IDEMPOTENCY_KEY_REQUIRED");
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) return failure("IDEMPOTENCY_KEY_INVALID");
  return null;
}

export async function searchTransactionCustomersAction(
  query: string,
): Promise<ActionState<CustomerOption[]>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");
  if (!canCreateTransaction(context.actor, context.activeOutlet.id)) {
    return forbiddenAction("TRANSACTION_WRITE_FORBIDDEN");
  }

  const q = query.trim().slice(0, 120);
  try {
    const page = await listCustomersPage(context.actor, context.activeOutlet.id, {
      q: q || undefined,
      limit: 20,
    });
    const data = page.data.map((customer) => ({
      id: customer.id,
      name: customer.name,
      phone: "phone" in customer ? customer.phone : "",
    }));
    return { status: "success", data };
  } catch (error) {
    return actionError(error);
  }
}

export async function loadTransactionVehiclesAction(
  customerId: string,
): Promise<ActionState<VehicleOption[]>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");
  if (!canCreateTransaction(context.actor, context.activeOutlet.id)) {
    return forbiddenAction("TRANSACTION_WRITE_FORBIDDEN");
  }
  if (!uuidSchema.safeParse(customerId).success) return failure("CUSTOMER_NOT_FOUND");

  try {
    const page = await listCustomerVehiclesPage(
      context.actor,
      context.activeOutlet.id,
      customerId,
      { limit: 100 },
    );
    const data = page.data.map((vehicle) => ({
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      make: vehicle.make,
      model: vehicle.model,
      modelYear: vehicle.modelYear,
      lastOdometer: vehicle.lastOdometer,
    }));
    return { status: "success", data };
  } catch (error) {
    return actionError(error);
  }
}

export async function searchTransactionPartsAction(
  query: string,
): Promise<ActionState<StockRow[]>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");
  if (!canCreateTransaction(context.actor, context.activeOutlet.id)) {
    return forbiddenAction("TRANSACTION_WRITE_FORBIDDEN");
  }

  const q = query.trim().slice(0, 120);
  if (q === "") return { status: "success", data: [] };

  try {
    const page = await listStockPage(context.actor, context.activeOutlet.id, {
      q,
      limit: 20,
    });
    return { status: "success", data: page.data };
  } catch (error) {
    return actionError(error);
  }
}

export async function previewTransactionTotalsAction(input: {
  items: unknown;
  discountAmount?: string;
}): Promise<PreviewTotals | null> {
  const context = await getBackofficeContext();
  if (!context || !context.activeOutlet) return null;
  if (!canCreateTransaction(context.actor, context.activeOutlet.id)) return null;

  const parsed = previewInputSchema.safeParse({
    items: input.items,
    discountAmount: input.discountAmount || "0.00",
  });
  if (!parsed.success) return null;

  try {
    const totals = calculateTransactionTotals({
      lines: parsed.data.items.map((item) => ({
        quantity: parseQuantity(item.quantity),
        unitPrice: parseMoney(item.unitPrice),
        discount: parseMoney(item.discountAmount),
      })),
      transactionDiscount: parseMoney(parsed.data.discountAmount),
      ratePercent: context.activeOutlet.taxRate,
      inclusive: context.activeOutlet.taxInclusive,
    });
    return {
      subtotal: formatMoney(totals.subtotal),
      discountAmount: formatMoney(totals.discountAmount),
      taxAmount: formatMoney(totals.taxAmount),
      total: formatMoney(totals.total),
      taxRate: context.activeOutlet.taxRate,
      taxInclusive: context.activeOutlet.taxInclusive,
      lines: totals.lines.map((line) => ({
        gross: formatMoney(line.gross),
        discount: formatMoney(line.discount),
        total: formatMoney(line.total),
      })),
    };
  } catch {
    return null;
  }
}

export async function createTransactionAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const outletId = context.activeOutlet.id;
  if (!canCreateTransaction(context.actor, outletId)) {
    return forbiddenAction("TRANSACTION_WRITE_FORBIDDEN");
  }

  const idempotencyKey = textValue(formData, "idempotencyKey");
  const keyFailure = validIdempotencyKey(idempotencyKey);
  if (keyFailure) return keyFailure;

  let items: unknown;
  try {
    items = JSON.parse(textValue(formData, "items"));
  } catch {
    return {
      status: "error",
      code: "VALIDATION_FAILED",
      message: messages.errors.validation,
      fieldErrors: { items: messages.errors.fields.items },
    };
  }

  const discountReasonCode = optionalText(formData, "discountReasonCode");
  const stockOverrideReason = optionalText(formData, "stockOverrideReason");
  const parsed = createTransactionSchema.safeParse({
    customerId: textValue(formData, "customerId"),
    vehicleId: textValue(formData, "vehicleId"),
    odometer: intValue(formData, "odometer"),
    notes: optionalText(formData, "notes"),
    discountAmount: textValue(formData, "discountAmount") || "0.00",
    ...(discountReasonCode ? { discountReasonCode } : {}),
    ...(stockOverrideReason ? { stockOverrideReason } : {}),
    items,
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const { detail } = await createTransaction(
      context.actor,
      outletId,
      idempotencyKey,
      parsed.data,
    );
    revalidatePath("/transactions");
    revalidatePath("/dashboard");
    revalidatePath(`/customers/${detail.customer.id}`);
    return {
      status: "success",
      message: messages.transactions.create.success,
      data: { id: detail.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function addTransactionPaymentAction(
  _previous: ActionState<PaymentCreateResponse["data"]>,
  formData: FormData,
): Promise<ActionState<PaymentCreateResponse["data"]>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const outletId = context.activeOutlet.id;
  if (!canRecordTransactionPayment(context.actor, outletId)) {
    return forbiddenAction("PAYMENT_WRITE_FORBIDDEN");
  }

  const transactionId = textValue(formData, "transactionId");
  if (!uuidSchema.safeParse(transactionId).success) return failure("TRANSACTION_NOT_FOUND");

  const idempotencyKey = textValue(formData, "idempotencyKey");
  const keyFailure = validIdempotencyKey(idempotencyKey);
  if (keyFailure) return keyFailure;

  const tenderedAmount = optionalText(formData, "tenderedAmount");
  const reference = optionalText(formData, "reference");
  const parsed = createPaymentRequestSchema.safeParse({
    method: textValue(formData, "method"),
    amount: textValue(formData, "amount"),
    ...(tenderedAmount ? { tenderedAmount } : {}),
    ...(reference ? { reference } : {}),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const result = await createPayment(
      context.actor,
      outletId,
      transactionId,
      idempotencyKey,
      parsed.data,
    );
    revalidatePath(`/transactions/${transactionId}`);
    revalidatePath("/transactions");
    revalidatePath("/dashboard");
    return {
      status: "success",
      message: messages.transactions.payment.success,
      data: result.value,
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function voidTransactionAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.activeOutlet) return failure("OUTLET_NOT_FOUND");

  const outletId = context.activeOutlet.id;
  if (!canVoidTransaction(context.actor, outletId)) {
    return forbiddenAction("TRANSACTION_VOID_FORBIDDEN");
  }

  const transactionId = textValue(formData, "transactionId");
  if (!uuidSchema.safeParse(transactionId).success) return failure("TRANSACTION_NOT_FOUND");

  const refundMethod = optionalText(formData, "refundMethod");
  const refundReference = optionalText(formData, "refundReference");
  const parsed = voidTransactionSchema.safeParse({
    reason: textValue(formData, "reason"),
    ...(refundMethod ? { refundMethod } : {}),
    ...(refundReference ? { refundReference } : {}),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    await voidTransaction(context.actor, outletId, transactionId, parsed.data);
    revalidatePath(`/transactions/${transactionId}`);
    revalidatePath("/transactions");
    revalidatePath("/dashboard");
  } catch (error) {
    return actionError(error);
  }
  redirect(`/transactions/${transactionId}?notice=void`);
}
