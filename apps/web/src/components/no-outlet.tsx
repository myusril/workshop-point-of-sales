import { messages } from "@/lib/messages";
import { EmptyState } from "@/components/empty-state";

export function NoOutlet({ description }: { description?: string }) {
  return (
    <EmptyState
      illustration="no-outlet"
      title={messages.settings.noOutletTitle}
      description={description ?? messages.settings.noOutletDescription}
    />
  );
}
