import type { HTMLAttributes } from "react";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = {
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

type AlertProps = HTMLAttributes<HTMLDivElement> & {
  variant?: keyof typeof variants;
  title?: string;
};

export function Alert({ variant = "info", title, className, children, ...props }: AlertProps) {
  const style = variants[variant];
  const Icon = style.icon;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
        style.className,
        className,
      )}
      {...props}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", style.iconClassName)} aria-hidden />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="break-words">{children}</div>
      </div>
    </div>
  );
}
