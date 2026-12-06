import { LoaderCircle } from "lucide-react";
import { messages } from "@/lib/messages";

export default function DashboardLoading() {
  return (
    <main className="grid min-h-svh place-items-center bg-muted/30 px-4">
      <p
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
        {messages.loading.dashboard}
      </p>
    </main>
  );
}
