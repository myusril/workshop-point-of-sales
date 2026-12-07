import { ChevronLeft, ChevronRight } from "lucide-react";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";

type CursorPaginationProps = {
  previousHref?: string | null;
  nextHref?: string | null;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
};

/**
 * Cursor pagination built from the official Pagination primitives. Cursor
 * pages are forward/backward links, not numbered pages.
 */
export function CursorPagination({
  previousHref,
  nextHref,
  previousLabel = messages.common.previous,
  nextLabel = messages.common.loadMore,
  className,
}: CursorPaginationProps) {
  if (!previousHref && !nextHref) return null;

  return (
    <Pagination aria-label={messages.common.pagination} className={cn("justify-end", className)}>
      <PaginationContent>
        {previousHref ? (
          <PaginationItem>
            <PaginationLink
              href={previousHref}
              aria-label={previousLabel}
              size="default"
              className="gap-1 px-2.5"
            >
              <ChevronLeft className="size-4" aria-hidden />
              {previousLabel}
            </PaginationLink>
          </PaginationItem>
        ) : null}
        {nextHref ? (
          <PaginationItem>
            <PaginationLink
              href={nextHref}
              aria-label={nextLabel}
              size="default"
              className="gap-1 px-2.5"
            >
              {nextLabel}
              <ChevronRight className="size-4" aria-hidden />
            </PaginationLink>
          </PaginationItem>
        ) : null}
      </PaginationContent>
    </Pagination>
  );
}
