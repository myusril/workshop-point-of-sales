import { Building2 } from "lucide-react";
import { messages } from "@/lib/messages";
import { EmptyState } from "@/components/empty-state";

export function NoOutlet({ description }: { description?: string }) {
  return (
    <EmptyState
      icon={Building2}
      title={messages.settings.noOutletTitle}
      description={description ?? messages.settings.noOutletDescription}
    />
  );
}
