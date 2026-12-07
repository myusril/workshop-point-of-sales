import { Skeleton } from "@/components/ui/skeleton";
import { messages } from "@/lib/messages";

export default function ReportLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{messages.loading.reports}</span>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-16 w-full" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
