"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DialogShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
};

const sizeClasses = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-5xl",
} as const;

/**
 * App composition around the official Radix Dialog. Field-bearing dialogs use
 * this shell so the header stays visible while the body scrolls.
 */
export function DialogShell({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
}: DialogShellProps) {
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) return;
    const rememberOpener = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('[role="dialog"], [role="alertdialog"]')) return;
      openerRef.current = target;
    };
    document.addEventListener("focusin", rememberOpener);
    return () => document.removeEventListener("focusin", rememberOpener);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current;
          if (!opener?.isConnected) return;
          event.preventDefault();
          opener.focus();
        }}
        className={cn(
          "flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden bg-card p-0 text-card-foreground",
          sizeClasses[size],
        )}
      >
        <DialogHeader className="shrink-0 gap-1 border-b px-5 py-4 pr-14 sm:px-6">
          <DialogTitle className="text-base tracking-tight">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-3.5 right-4 text-muted-foreground"
          aria-label={messages.common.close}
          title={messages.common.close}
          onClick={() => onOpenChange(false)}
        >
          <X className="size-4" aria-hidden />
        </Button>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
