import { Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { messages } from "@/lib/messages";

export function BrandMark({
  showTagline = false,
  inverted = false,
}: {
  showTagline?: boolean;
  inverted?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          "bg-primary text-primary-foreground",
        )}
        aria-hidden
      >
        <Wrench className="size-4.5" strokeWidth={2.2} />
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            "block truncate text-sm font-semibold tracking-tight",
            inverted ? "text-panel-foreground" : "text-foreground",
          )}
        >
          {messages.appName}
        </span>
        {showTagline ? (
          <span
            className={cn(
              "block truncate text-xs",
              inverted ? "text-panel-muted" : "text-muted-foreground",
            )}
          >
            {messages.appTagline}
          </span>
        ) : null}
      </span>
    </div>
  );
}
