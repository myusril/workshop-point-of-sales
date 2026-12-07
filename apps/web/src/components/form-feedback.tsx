import { fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";

export function FormFeedback({ state }: { state: ActionState }) {
  if (state.status === "error") {
    return <StatusAlert tone="error">{state.message}</StatusAlert>;
  }
  if (state.status === "success") {
    return <StatusAlert tone="success">{state.message ?? messages.common.saved}</StatusAlert>;
  }
  return null;
}

export function FieldError({ state, name }: { state: ActionState; name: string }) {
  const message = fieldError(state, name);
  if (!message) return null;
  return (
    <p id={`${name}-error`} className="text-xs font-medium text-destructive-text">
      {message}
    </p>
  );
}
