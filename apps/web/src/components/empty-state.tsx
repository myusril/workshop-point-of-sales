import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Illustration, type IllustrationName } from "@/components/illustration";

export function EmptyState({
  title,
  description,
  action,
  illustration = "empty-no-data",
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  illustration?: IllustrationName;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "flex flex-col items-center justify-center gap-0 border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      <Illustration name={illustration} decorative className="h-32 w-auto max-w-full sm:h-40" />
      <p className="mt-4 text-sm font-semibold">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </Card>
  );
}
