import type { ReactNode } from "react";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export function IndexFilterBar({
  children,
  actions,
  label = messages.filters.label,
  className,
}: {
  children: ReactNode;
  actions: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <Card data-slot="index-filter-bar" className={cn("min-w-0 gap-0 p-0", className)}>
      <form method="get" role="search" aria-label={label} className="min-w-0 p-3">
        <div
          data-slot="index-filter-fields"
          className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {children}
        </div>
        <div
          data-slot="index-filter-actions"
          className="mt-3 flex flex-col gap-2 border-t pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end"
        >
          {actions}
        </div>
      </form>
    </Card>
  );
}
