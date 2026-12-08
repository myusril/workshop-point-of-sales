"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Wrench } from "lucide-react";
import type { Mechanic } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { createMechanicAction, updateMechanicAction } from "@/app/(backoffice)/settings/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type MechanicDialogProps = {
  mode: "create" | "edit";
  mechanic?: Mechanic;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  showIcon?: boolean;
};

function MechanicForm({
  mode,
  mechanic,
  onDone,
}: {
  mode: "create" | "edit";
  mechanic?: Mechanic;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createMechanicAction : updateMechanicAction;
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.push(
        `/settings/mechanics?notice=${mode === "create" ? "mechanic-created" : "mechanic-updated"}`,
      );
    }, 550);
    return () => clearTimeout(timer);
  }, [state, mode, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {mode === "edit" && mechanic ? (
        <input type="hidden" name="mechanicId" value={mechanic.id} />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="mechanic-name">
          {messages.settings.mechanics.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="mechanic-name"
          name="name"
          defaultValue={mechanic?.name ?? ""}
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
          autoFocus
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="mechanic-phone">{messages.settings.mechanics.phone}</Label>
        <Input
          id="mechanic-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={mechanic?.phone ?? ""}
          aria-invalid={invalid("phone") || undefined}
          aria-describedby="mechanic-phone-hint"
        />
        <p id="mechanic-phone-hint" className="text-xs text-muted-foreground">
          {messages.settings.mechanics.phoneHint}
        </p>
        <FieldError state={state} name="phone" />
      </div>

      {mode === "edit" ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id="mechanic-active"
            name="isActive"
            value="true"
            defaultChecked={mechanic?.isActive ?? true}
          />
          <Label htmlFor="mechanic-active">{messages.settings.mechanics.isActive}</Label>
        </div>
      ) : null}

      <FormFeedback state={state} />

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.saving}
            </>
          ) : mode === "create" ? (
            messages.settings.mechanics.submitAdd
          ) : (
            messages.settings.mechanics.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function MechanicDialog({
  mode,
  mechanic,
  triggerLabel,
  triggerVariant = "default",
  showIcon = false,
}: MechanicDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.settings.mechanics.newMechanic;
  const TriggerIcon = mode === "create" ? Wrench : Pencil;

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerVariant === "ghost" ? "sm" : "default"}
        className={triggerVariant === "ghost" ? "h-8 min-h-8 px-2 font-medium" : undefined}
        onClick={() => setOpen(true)}
        data-table-action={triggerVariant === "ghost" ? "true" : undefined}
      >
        {showIcon ? <TriggerIcon className="size-4" aria-hidden /> : null}
        {label}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={
          mode === "create"
            ? messages.settings.mechanics.addTitle
            : messages.settings.mechanics.editTitle
        }
        description={
          mode === "create"
            ? messages.settings.mechanics.addDescription
            : messages.settings.mechanics.editDescription
        }
      >
        {open ? (
          <MechanicForm mode={mode} mechanic={mechanic} onDone={() => setOpen(false)} />
        ) : null}
      </DialogShell>
    </>
  );
}
