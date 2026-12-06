export type FieldErrors = Record<string, string>;

export type ActionSuccess<T = unknown> = {
  status: "success";
  message?: string;
  data?: T;
  existingCustomerId?: string;
  existingVehicleId?: string;
};

export type ActionFailure = {
  status: "error";
  code: string;
  message: string;
  fieldErrors?: FieldErrors;
  details?: unknown;
  existingCustomerId?: string;
  existingVehicleId?: string;
};

export type ActionState<T = unknown> = { status: "idle" } | ActionSuccess<T> | ActionFailure;

export const IDLE_ACTION_STATE = { status: "idle" } as const;

export function fieldError(state: ActionState, name: string): string | undefined {
  return state.status === "error" ? state.fieldErrors?.[name] : undefined;
}
