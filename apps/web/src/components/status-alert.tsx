import type { ComponentProps, ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const tones = {
  info: {
    className: "border-border bg-muted/50 text-foreground",
    icon: Info,
    iconClassName: "text-muted-foreground",
  },
  success: {
    className: "border-success/30 bg-success/10 text-foreground",
    icon: CheckCircle2,
    iconClassName: "text-success",
  },
  warning: {
    className: "border-amber-500/40 bg-amber-500/10 text-foreground",
    icon: TriangleAlert,
    iconClassName: "text-amber-700 dark:text-amber-400",
  },
  error: {
    className: "border-destructive/30 bg-destructive/10 text-destructive-text",
    icon: CircleAlert,
    iconClassName: "text-destructive-text",
  },
} as const;

type StatusAlertProps = Omit<ComponentProps<typeof Alert>, "variant" | "title"> & {
  tone?: keyof typeof tones;
  title?: ReactNode;
};

/**
 * App composition around the official Alert. Error alerts announce as
 * `role="alert"`; every other tone uses `role="status"`.
 */
export function StatusAlert({
  tone = "info",
  title,
  className,
  children,
  ...props
}: StatusAlertProps) {
  const style = tones[tone];
  const Icon = style.icon;
  return (
    <Alert
      {...props}
      variant="default"
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 px-3.5 py-3 text-sm", style.className, className)}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", style.iconClassName)} aria-hidden />
      <div className="col-start-2 min-w-0 space-y-1">
        {title ? <AlertTitle className="text-current">{title}</AlertTitle> : null}
        <AlertDescription className="text-current">
          <div className="break-words">{children}</div>
        </AlertDescription>
      </div>
    </Alert>
  );
}
