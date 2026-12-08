import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TableActionProps = {
  icon: LucideIcon;
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  destructive?: boolean;
  disabled?: boolean;
  pending?: boolean;
  className?: string;
};

/**
 * Text + 16px icon action for a table row. Ghost by default: no border, fill,
 * or shadow at rest; hover/focus comes from the shared Button primitive.
 */
export function TableAction({
  icon: Icon,
  children,
  href,
  onClick,
  type = "button",
  destructive = false,
  disabled = false,
  pending = false,
  className,
}: TableActionProps) {
  const classes = cn(
    "h-8 min-h-8 px-2 font-medium",
    destructive ? "text-destructive-text hover:text-destructive-text" : null,
    className,
  );
  const content = (
    <>
      <Icon className="size-4" aria-hidden />
      {children}
    </>
  );

  if (href) {
    return (
      <Button asChild variant="ghost" size="sm" className={classes} data-table-action="true">
        <Link href={href}>{content}</Link>
      </Button>
    );
  }

  return (
    <Button
      type={type}
      variant="ghost"
      size="sm"
      className={classes}
      onClick={onClick}
      disabled={disabled}
      aria-busy={pending || undefined}
      data-table-action="true"
    >
      {content}
    </Button>
  );
}
