"use server";

import { revalidatePath } from "next/cache";
import {
  createCustomerSchema,
  createVehicleSchema,
  updateCustomerSchema,
  updateVehicleSchema,
  uuidSchema,
} from "@workshop/contracts";
import { nullableText, optionalText, intOrNull, textValue } from "@/lib/form-data";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { actionError, forbiddenAction, unauthorizedAction } from "@/lib/action-error";
import type { ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { createCustomer, updateCustomer } from "@/server/services/customers";
import { createVehicle, updateVehicle } from "@/server/services/vehicles";

export async function createCustomerAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canWriteCustomers) return forbiddenAction("CUSTOMER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = createCustomerSchema.safeParse({
    name: textValue(formData, "name"),
    phone: textValue(formData, "phone"),
    email: optionalText(formData, "email"),
    address: optionalText(formData, "address"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const customer = await createCustomer(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/customers");
    return {
      status: "success",
      message: messages.customers.form.successCreate,
      data: { id: customer.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateCustomerAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canWriteCustomers) return forbiddenAction("CUSTOMER_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const customerId = textValue(formData, "customerId");
  if (!uuidSchema.safeParse(customerId).success) return forbiddenAction("CUSTOMER_NOT_FOUND");

  const parsed = updateCustomerSchema.safeParse({
    name: textValue(formData, "name"),
    phone: textValue(formData, "phone"),
    email: nullableText(formData, "email"),
    address: nullableText(formData, "address"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const customer = await updateCustomer(
      context.actor,
      context.activeOutlet.id,
      customerId,
      parsed.data,
    );
    revalidatePath("/customers");
    revalidatePath(`/customers/${customerId}`);
    return {
      status: "success",
      message: messages.customers.form.successEdit,
      data: { id: customer.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function createVehicleAction(
  _previous: ActionState<{ id: string; customerId: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string; customerId: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canWriteCustomers) return forbiddenAction("VEHICLE_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = createVehicleSchema.safeParse({
    customerId: textValue(formData, "customerId"),
    plateNumber: textValue(formData, "plateNumber"),
    make: optionalText(formData, "make"),
    model: optionalText(formData, "model"),
    modelYear: intOrNull(formData, "modelYear"),
    color: optionalText(formData, "color"),
    vin: optionalText(formData, "vin"),
    lastOdometer: intOrNull(formData, "lastOdometer"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const vehicle = await createVehicle(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath(`/customers/${parsed.data.customerId}`);
    revalidatePath("/customers");
    return {
      status: "success",
      message: messages.customers.vehicleForm.successCreate,
      data: { id: vehicle.id, customerId: vehicle.customerId },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateVehicleAction(
  _previous: ActionState<{ id: string; customerId: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string; customerId: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canWriteCustomers) return forbiddenAction("VEHICLE_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const vehicleId = textValue(formData, "vehicleId");
  const customerId = textValue(formData, "customerId");
  if (!uuidSchema.safeParse(vehicleId).success || !uuidSchema.safeParse(customerId).success) {
    return forbiddenAction("VEHICLE_NOT_FOUND");
  }

  const parsed = updateVehicleSchema.safeParse({
    plateNumber: textValue(formData, "plateNumber"),
    make: textValue(formData, "make"),
    model: textValue(formData, "model"),
    modelYear: intOrNull(formData, "modelYear"),
    color: textValue(formData, "color"),
    vin: textValue(formData, "vin"),
    lastOdometer: intOrNull(formData, "lastOdometer"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const vehicle = await updateVehicle(
      context.actor,
      context.activeOutlet.id,
      vehicleId,
      parsed.data,
    );
    revalidatePath(`/customers/${customerId}`);
    return {
      status: "success",
      message: messages.customers.vehicleForm.successEdit,
      data: { id: vehicle.id, customerId: vehicle.customerId },
    };
  } catch (error) {
    return actionError(error);
  }
}
