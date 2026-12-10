import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

/** One card per index list: toolbar, divider, table/empty body, pagination. */
export function IndexListCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      data-slot="index-list-card"
      className={cn("min-w-0 gap-0 overflow-hidden p-0", className)}
    >
      {children}
    </Card>
  );
}

/**
 * Body of the index card. The table's own frame is flattened so the divider
 * sits directly on the header and the card owns the only border.
 */
export function IndexListBody({
  children,
  pagination,
  className,
}: {
  children: ReactNode;
  pagination?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="index-list-body"
      className={cn(
        "min-w-0 border-t",
        "[&_[data-slot=table-container]]:rounded-none [&_[data-slot=table-container]]:border-0 [&_[data-slot=table-container]]:shadow-none",
        "[&>[data-slot=card]]:rounded-none [&>[data-slot=card]]:border-0 [&>[data-slot=card]]:shadow-none",
        className,
      )}
    >
      {children}
      {pagination ? (
        <div
          data-slot="index-list-pagination"
          className="flex min-w-0 justify-end border-t px-3 py-2"
        >
          {pagination}
        </div>
      ) : null}
    </div>
  );
}
