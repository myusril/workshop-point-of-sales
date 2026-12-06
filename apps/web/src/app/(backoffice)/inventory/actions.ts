"use server";

import { revalidatePath } from "next/cache";
import {
  createPartSchema,
  stockAdjustmentInputSchema,
  updatePartSchema,
  uuidSchema,
} from "@workshop/contracts";
import type { StockMovement } from "@workshop/contracts";
import { checkboxValue, textValue } from "@/lib/form-data";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { actionError, forbiddenAction, unauthorizedAction } from "@/lib/action-error";
import type { ActionState } from "@/lib/action-result";
import { formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { createPart, updatePart } from "@/server/services/parts";
import { adjustStock, listStockMovementsPage } from "@/server/services/stock";

export async function createPartAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.isOwner) return forbiddenAction("PARTS_WRITE_OWNER_ONLY");

  const parsed = createPartSchema.safeParse({
    sku: textValue(formData, "sku"),
    name: textValue(formData, "name"),
    unit: textValue(formData, "unit"),
    costPrice: textValue(formData, "costPrice"),
    sellingPrice: textValue(formData, "sellingPrice"),
    isActive: checkboxValue(formData, "isActive"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const part = await createPart(context.actor, parsed.data);
    revalidatePath("/inventory");
    return {
      status: "success",
      message: messages.inventory.partForm.successCreate,
      data: { id: part.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function updatePartAction(
  _previous: ActionState<{ id: string }>,
  formData: FormData,
): Promise<ActionState<{ id: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.isOwner) return forbiddenAction("PARTS_WRITE_OWNER_ONLY");

  const partId = textValue(formData, "partId");
  if (!uuidSchema.safeParse(partId).success) return forbiddenAction("PART_NOT_FOUND");

  const parsed = updatePartSchema.safeParse({
    sku: textValue(formData, "sku"),
    name: textValue(formData, "name"),
    unit: textValue(formData, "unit"),
    costPrice: textValue(formData, "costPrice"),
    sellingPrice: textValue(formData, "sellingPrice"),
    isActive: checkboxValue(formData, "isActive"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const part = await updatePart(context.actor, partId, parsed.data);
    revalidatePath("/inventory");
    return {
      status: "success",
      message: messages.inventory.partForm.successEdit,
      data: { id: part.id },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function adjustStockAction(
  _previous: ActionState<{ partId: string; quantityOnHand: string }>,
  formData: FormData,
): Promise<ActionState<{ partId: string; quantityOnHand: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canAdjustStock) return forbiddenAction("STOCK_WRITE_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");

  const parsed = stockAdjustmentInputSchema.safeParse({
    partId: textValue(formData, "partId"),
    quantityDelta: textValue(formData, "quantityDelta"),
    unitCost: textValue(formData, "unitCost"),
    reason: textValue(formData, "reason"),
  });
  if (!parsed.success) return actionError(parsed.error);

  try {
    const result = await adjustStock(context.actor, context.activeOutlet.id, parsed.data);
    revalidatePath("/inventory");
    return {
      status: "success",
      message: messages.inventory.adjust.success.replace(
        "{quantity}",
        formatQuantity(result.quantityOnHand),
      ),
      data: { partId: result.partId, quantityOnHand: result.quantityOnHand },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function loadStockMovementsAction(
  partId: string,
  cursor?: string,
): Promise<ActionState<{ data: StockMovement[]; nextCursor?: string }>> {
  const context = await getBackofficeContext();
  if (!context) return unauthorizedAction();
  if (!context.canReadStock) return forbiddenAction("STOCK_READ_FORBIDDEN");
  if (!context.activeOutlet) return forbiddenAction("OUTLET_NOT_FOUND");
  if (!uuidSchema.safeParse(partId).success) return forbiddenAction("PART_NOT_FOUND");
  if (cursor !== undefined && cursor.length > 512) return forbiddenAction("VALIDATION_FAILED");

  try {
    const page = await listStockMovementsPage(context.actor, context.activeOutlet.id, partId, {
      cursor,
      limit: 25,
    });
    return { status: "success", data: page };
  } catch (error) {
    return actionError(error);
  }
}
