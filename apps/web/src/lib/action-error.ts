import { ZodError } from "zod";
import { ApiError } from "@/server/errors";
import { getLogger } from "@/server/logger";
import { apiErrorMessage, fieldErrorMessage } from "./api-errors";
import type { ActionFailure, FieldErrors } from "./action-result";
import { messages } from "./messages";

function zodFieldErrors(error: ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "form";
    if (!(path in fields)) fields[path] = fieldErrorMessage(path, issue.message);
  }
  return fields;
}

function conflictIds(
  details: unknown,
): Pick<ActionFailure, "existingCustomerId" | "existingVehicleId"> {
  if (typeof details !== "object" || details === null) return {};
  const record = details as Record<string, unknown>;
  return {
    ...(typeof record.customerId === "string" ? { existingCustomerId: record.customerId } : {}),
    ...(typeof record.vehicleId === "string" ? { existingVehicleId: record.vehicleId } : {}),
  };
}

export function unauthorizedAction(): ActionFailure {
  return {
    status: "error",
    code: "UNAUTHORIZED",
    message: messages.errors.sessionExpired,
  };
}

export function forbiddenAction(code = "FORBIDDEN"): ActionFailure {
  return {
    status: "error",
    code,
    message: apiErrorMessage(code),
  };
}

export function actionError(error: unknown): ActionFailure {
  if (error instanceof ZodError) {
    return {
      status: "error",
      code: "VALIDATION_FAILED",
      message: messages.errors.validation,
      fieldErrors: zodFieldErrors(error),
    };
  }
  if (error instanceof ApiError) {
    return {
      status: "error",
      code: error.code,
      message: apiErrorMessage(error.code),
      ...(error.details === undefined ? {} : { details: error.details }),
      ...conflictIds(error.details),
    };
  }
  getLogger().error(
    { error: { name: error instanceof Error ? error.name : "UnknownError" } },
    "unhandled server action error",
  );
  return {
    status: "error",
    code: "INTERNAL_ERROR",
    message: messages.errors.internal,
  };
}
