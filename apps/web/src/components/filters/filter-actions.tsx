import Link from "next/link";
import { RotateCcw, Search } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";

export function FilterActions({
  applyLabel = messages.common.search,
  resetHref,
  showReset = true,
  resetLabel = messages.common.reset,
}: {
  applyLabel?: string;
  resetHref: string;
  showReset?: boolean;
  resetLabel?: string;
}) {
  return (
    <>
      <Button type="submit" size="lg" data-filter-action="apply" className="w-full sm:w-auto">
        <Search className="size-4" aria-hidden />
        {applyLabel}
      </Button>
      {showReset ? (
        <Button asChild variant="ghost" size="lg" className="w-full sm:w-auto">
          <Link href={resetHref} data-filter-action="reset">
            <RotateCcw className="size-4" aria-hidden />
            {resetLabel}
          </Link>
        </Button>
      ) : null}
    </>
  );
}
