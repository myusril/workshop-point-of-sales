import { fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { Alert } from "@/components/ui/alert";

export function FormFeedback({ state }: { state: ActionState }) {
  if (state.status === "error") {
    return (
      <Alert variant="error" role="alert">
        {state.message}
      </Alert>
    );
  }
  if (state.status === "success") {
    return (
      <Alert variant="success" role="status">
        {state.message ?? messages.common.saved}
      </Alert>
    );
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
