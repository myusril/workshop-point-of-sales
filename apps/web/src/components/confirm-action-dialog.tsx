"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { FormFeedback } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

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

  return (
    <>
      <Button type="button" variant={triggerVariant} size="sm" onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={title} description={description}>
        {open ? (
          <form action={formAction} className="space-y-4">
            {Object.entries(hidden).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <FormFeedback state={state} />
            <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                {messages.common.cancel}
              </Button>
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
            </div>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}
