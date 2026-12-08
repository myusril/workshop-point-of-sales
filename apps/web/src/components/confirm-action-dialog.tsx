"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, LoaderCircle, Power } from "lucide-react";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { FormFeedback } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type ConfirmActionDialogProps = {
  action: (
    previous: ActionState<{ id: string }>,
    formData: FormData,
  ) => Promise<ActionState<{ id: string }>>;
  hidden: Record<string, string>;
  title: string;
  description: string;
  triggerLabel: string;
  confirmLabel: string;
  triggerIcon?: "ban" | "power";
  triggerVariant?: "default" | "outline" | "ghost" | "secondary" | "destructive";
  confirmVariant?: "default" | "outline" | "ghost" | "secondary" | "destructive";
};

export function ConfirmActionDialog({
  action,
  hidden,
  title,
  description,
  triggerLabel,
  confirmLabel,
  triggerIcon,
  triggerVariant = "outline",
  confirmVariant = "destructive",
}: ConfirmActionDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      setOpen(false);
      router.refresh();
    }, 550);
    return () => clearTimeout(timer);
  }, [state, router]);

  const destructiveTrigger = confirmVariant === "destructive";
  const TriggerIcon = triggerIcon === "ban" ? Ban : triggerIcon === "power" ? Power : null;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size="sm"
          className={
            triggerVariant === "ghost"
              ? `h-8 min-h-8 px-2 font-medium${
                  destructiveTrigger ? " text-destructive-text hover:text-destructive-text" : ""
                }`
              : undefined
          }
          onClick={() => setOpen(true)}
          data-table-action={triggerVariant === "ghost" && TriggerIcon ? "true" : undefined}
        >
          {TriggerIcon ? <TriggerIcon className="size-4" aria-hidden /> : null}
          {triggerLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <form action={formAction} className="space-y-4">
          {Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <FormFeedback state={state} />
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                {messages.common.cancel}
              </Button>
            </AlertDialogCancel>
            <Button type="submit" variant={confirmVariant} disabled={pending} aria-busy={pending}>
              {pending ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  {messages.common.saving}
                </>
              ) : (
                confirmLabel
              )}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
