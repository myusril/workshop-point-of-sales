"use server";

import { revalidatePath } from "next/cache";
import {
  createMechanicSchema,
  createMembershipSchema,
  createOutletSchema,
  createServiceSchema,
  updateMechanicSchema,
  updateMembershipSchema,
  updateOutletSchema,
  updateServiceSchema,
  uuidSchema,
} from "@workshop/contracts";
import { checkboxValue, nullableText, optionalText, textValue } from "@/lib/form-data";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { actionError, forbiddenAction, unauthorizedAction } from "@/lib/action-error";
import type { ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import {
  addOutletMember,
  createOutlet,
  deactivateOutlet,
  deleteMembership,
  updateMembership,
  updateOutlet,
} from "@/server/services/outlets";
import { createMechanic, updateMechanic } from "@/server/services/mechanics";
import {
  createService,
  setServiceActive,
  updateService,
} from "@/server/services/service-catalogue";

export async function createOutletAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.isOwner) return forbiddenAction("OWNER_REQUIRED");

  const parsed = createOutletSchema.safeParse({
    code: textValue(formData, "code").toUpperCase(),
    name: textValue(formData, "name"),
    taxRate: textValue(formData, "taxRate"),
    taxInclusive: checkboxValue(formData, "taxInclusive"),
    receiptHeader: optionalText(formData, "receiptHeader"),
    receiptFooter: optionalText(formData, "receiptFooter"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const outlet = await createOutlet(context.actor, parsed.data);
    revalidatePath("/settings/outlets");
    revalidatePath("/dashboard");
    return {
      status: "success",
      message: messages.settings.notices.created,
      data: { id: outlet.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateOutletAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.isOwner) return forbiddenAction("OUTLET_SETTINGS_FORBIDDEN");

  const outletId = textValue(formData, "outletId");
  if (!uuidSchema.safeParse(outletId).success) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = updateOutletSchema.safeParse({
    name: textValue(formData, "name"),
    taxRate: textValue(formData, "taxRate"),
    taxInclusive: checkboxValue(formData, "taxInclusive"),
    receiptHeader: nullableText(formData, "receiptHeader"),
    receiptFooter: nullableText(formData, "receiptFooter"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const outlet = await updateOutlet(context.actor, outletId, parsed.data);
    revalidatePath("/settings/outlets");
    revalidatePath("/dashboard");
    return {
      status: "success",
      message: messages.settings.notices.updated,
      data: { id: outlet.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function deactivateOutletAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.isOwner) return forbiddenAction("OWNER_REQUIRED");

  const outletId = textValue(formData, "outletId");
  if (!uuidSchema.safeParse(outletId).success) return forbiddenAction("OUTLET_NOT_FOUND");

  try {
    const result = await deactivateOutlet(context.actor, outletId);
    revalidatePath("/settings/outlets");
    revalidatePath("/dashboard");
    return {
      status: "success",
      message: messages.settings.notices.deactivated,
      data: { id: result.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function addStaffAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("STAFF_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = createMembershipSchema.safeParse({
    role: textValue(formData, "role"),
    email: textValue(formData, "email"),
    name: textValue(formData, "name"),
    password: textValue(formData, "password"),
  });
  if (!parsed.success) return actionError(parsed.error);
  if (!context.isOwner && parsed.data.role === "admin") {
    return forbiddenAction("ADMIN_PROMOTION_FORBIDDEN");
  }

  try {
    const membership = await addOutletMember(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/settings/staff");
    return {
      status: "success",
      message: messages.settings.notices.staffCreated,
      data: { id: membership.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateStaffRoleAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("STAFF_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const membershipId = textValue(formData, "membershipId");
  if (!uuidSchema.safeParse(membershipId).success) {
    return forbiddenAction("MEMBERSHIP_NOT_FOUND");
  }
  const parsed = updateMembershipSchema.safeParse({ role: textValue(formData, "role") });
  if (!parsed.success) return actionError(parsed.error);
  if (!context.isOwner && parsed.data.role === "admin") {
    return forbiddenAction("ADMIN_PROMOTION_FORBIDDEN");
  }

  try {
    const membership = await updateMembership(
      context.actor,
      context.activeOutlet.id,
      membershipId,
      parsed.data,
    );
    revalidatePath("/settings/staff");
    return {
      status: "success",
      message: messages.settings.notices.staffUpdated,
      data: { id: membership.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function revokeStaffAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("STAFF_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const membershipId = textValue(formData, "membershipId");
  if (!uuidSchema.safeParse(membershipId).success) {
    return forbiddenAction("MEMBERSHIP_NOT_FOUND");
  }

  try {
    const result = await deleteMembership(context.actor, context.activeOutlet.id, membershipId);
    revalidatePath("/settings/staff");
    return {
      status: "success",
      message: messages.settings.notices.staffRevoked,
      data: { id: result.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function createMechanicAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("MECHANIC_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = createMechanicSchema.safeParse({
    name: textValue(formData, "name"),
    phone: optionalText(formData, "phone"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const mechanic = await createMechanic(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/settings/mechanics");
    return {
      status: "success",
      message: messages.settings.notices.mechanicCreated,
      data: { id: mechanic.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateMechanicAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("MECHANIC_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const mechanicId = textValue(formData, "mechanicId");
  if (!uuidSchema.safeParse(mechanicId).success) return forbiddenAction("MECHANIC_NOT_FOUND");

  const parsed = updateMechanicSchema.safeParse({
    name: textValue(formData, "name"),
    phone: nullableText(formData, "phone"),
    isActive: checkboxValue(formData, "isActive"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const mechanic = await updateMechanic(
      context.actor,
      context.activeOutlet.id,
      mechanicId,
      parsed.data,
    );
    revalidatePath("/settings/mechanics");
    return {
      status: "success",
      message: messages.settings.notices.mechanicUpdated,
      data: { id: mechanic.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function setMechanicActiveAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("MECHANIC_MANAGE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const mechanicId = textValue(formData, "mechanicId");
  if (!uuidSchema.safeParse(mechanicId).success) return forbiddenAction("MECHANIC_NOT_FOUND");
  const active = textValue(formData, "isActive") === "true";
  const parsed = updateMechanicSchema.safeParse({ isActive: active });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const mechanic = await updateMechanic(
      context.actor,
      context.activeOutlet.id,
      mechanicId,
      parsed.data,
    );
    revalidatePath("/settings/mechanics");
    return {
      status: "success",
      message: active
        ? messages.settings.notices.mechanicActivated
        : messages.settings.notices.mechanicDeactivated,
      data: { id: mechanic.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

function serviceActionError(error: unknown) {
  const failure = actionError(error);
  if (failure.code !== "SERVICE_NAME_TAKEN") return failure;
  return {
    ...failure,
    fieldErrors: {
      ...failure.fieldErrors,
      name: messages.errors.codes.SERVICE_NAME_TAKEN,
    },
  };
}

export async function createServiceAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("SERVICE_MANAGE_FORBIDDEN");

  const parsed = createServiceSchema.safeParse({
    name: textValue(formData, "name"),
    defaultPrice: textValue(formData, "defaultPrice"),
    sortOrder: textValue(formData, "sortOrder"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const service = await createService(context.actor, parsed.data);
    revalidatePath("/settings/services");
    revalidatePath("/transactions/new");
    return {
      status: "success",
      message: messages.settings.notices.serviceCreated,
      data: { id: service.id },
    };
  } catch (error) {
    return serviceActionError(error);
  }
}

export async function updateServiceAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("SERVICE_MANAGE_FORBIDDEN");

  const serviceId = textValue(formData, "serviceId");
  if (!uuidSchema.safeParse(serviceId).success) return forbiddenAction("SERVICE_NOT_FOUND");

  const sortOrder = textValue(formData, "sortOrder");
  const parsed = updateServiceSchema.safeParse({
    name: textValue(formData, "name"),
    defaultPrice: textValue(formData, "defaultPrice"),
    isActive: checkboxValue(formData, "isActive"),
    sortOrder: sortOrder === "" ? undefined : sortOrder,
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const service = await updateService(context.actor, serviceId, parsed.data);
    revalidatePath("/settings/services");
    revalidatePath("/transactions/new");
    return {
      status: "success",
      message: messages.settings.notices.serviceUpdated,
      data: { id: service.id },
    };
  } catch (error) {
    return serviceActionError(error);
  }
}

export async function setServiceActiveAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canUseSettings) return forbiddenAction("SERVICE_MANAGE_FORBIDDEN");

  const serviceId = textValue(formData, "serviceId");
  if (!uuidSchema.safeParse(serviceId).success) return forbiddenAction("SERVICE_NOT_FOUND");
  const isActive = textValue(formData, "isActive") === "true";

  try {
    const service = await setServiceActive(context.actor, serviceId, isActive);
    revalidatePath("/settings/services");
    revalidatePath("/transactions/new");
    return {
      status: "success",
      message: isActive
        ? messages.settings.notices.serviceActivated
        : messages.settings.notices.serviceDeactivated,
      data: { id: service.id },
    };
  } catch (error) {
    return actionError(error);
  }
}
