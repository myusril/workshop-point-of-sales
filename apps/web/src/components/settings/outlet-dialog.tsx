"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus } from "lucide-react";
import type { OutletDetail } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { createOutletAction, updateOutletAction } from "@/app/(backoffice)/settings/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type OutletDialogProps = {
  mode: "create" | "edit";
  outlet?: OutletDetail;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  showIcon?: boolean;
};

function OutletForm({
  mode,
  outlet,
  onDone,
}: {
  mode: "create" | "edit";
  outlet?: OutletDetail;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createOutletAction : updateOutletAction;
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.push(`/settings/outlets?notice=${mode === "create" ? "created" : "updated"}`);
    }, 550);
    return () => clearTimeout(timer);
  }, [state, mode, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {mode === "edit" && outlet ? <input type="hidden" name="outletId" value={outlet.id} /> : null}

      {mode === "create" ? (
        <div className="space-y-2">
          <Label htmlFor="outlet-code">
            {messages.settings.outlets.code}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="outlet-code"
            name="code"
            placeholder={messages.settings.outlets.codePlaceholder}
            autoCapitalize="characters"
            className="uppercase"
            required
            aria-required
            aria-invalid={invalid("code") || undefined}
            aria-describedby="outlet-code-hint"
            autoFocus
          />
          <p id="outlet-code-hint" className="text-xs text-muted-foreground">
            {messages.settings.outlets.codeHint}
          </p>
          <FieldError state={state} name="code" />
        </div>
      ) : outlet ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">{messages.settings.outlets.code}</p>
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium tabular-nums">
            {outlet.code}
          </p>
          <p className="text-xs text-muted-foreground">
            {messages.settings.outlets.editDescription}
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="outlet-name">
          {messages.settings.outlets.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="outlet-name"
          name="name"
          defaultValue={outlet?.name ?? ""}
          placeholder={messages.settings.outlets.namePlaceholder}
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
          autoFocus={mode === "edit"}
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="outlet-tax-rate">
          {messages.settings.outlets.taxRate}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="outlet-tax-rate"
          name="taxRate"
          inputMode="decimal"
          defaultValue={moneyInputValue(outlet?.taxRate ?? "11.00")}
          required
          aria-required
          aria-invalid={invalid("taxRate") || undefined}
        />
        <FieldError state={state} name="taxRate" />
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="outlet-tax-inclusive"
          name="taxInclusive"
          value="true"
          defaultChecked={outlet?.taxInclusive ?? false}
        />
        <Label htmlFor="outlet-tax-inclusive">{messages.settings.outlets.taxInclusive}</Label>
      </div>

      <div className="space-y-2">
        <Label htmlFor="outlet-receipt-header">{messages.settings.outlets.receiptHeader}</Label>
        <Textarea
          id="outlet-receipt-header"
          name="receiptHeader"
          defaultValue={outlet?.receiptHeader ?? ""}
          maxLength={500}
          aria-invalid={invalid("receiptHeader") || undefined}
        />
        <FieldError state={state} name="receiptHeader" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="outlet-receipt-footer">{messages.settings.outlets.receiptFooter}</Label>
        <Textarea
          id="outlet-receipt-footer"
          name="receiptFooter"
          defaultValue={outlet?.receiptFooter ?? ""}
          maxLength={500}
          aria-invalid={invalid("receiptFooter") || undefined}
        />
        <FieldError state={state} name="receiptFooter" />
      </div>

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
            messages.settings.outlets.submitCreate
          ) : (
            messages.settings.outlets.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function OutletDialog({
  mode,
  outlet,
  triggerLabel,
  triggerVariant = "default",
  showIcon = false,
}: OutletDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.settings.outlets.newOutlet;
  const TriggerIcon = mode === "create" ? Plus : Pencil;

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
            ? messages.settings.outlets.createTitle
            : messages.settings.outlets.editTitle
        }
        description={
          mode === "create"
            ? messages.settings.outlets.createDescription
            : messages.settings.outlets.editDescription
        }
        size="lg"
      >
        {open ? <OutletForm mode={mode} outlet={outlet} onDone={() => setOpen(false)} /> : null}
      </DialogShell>
    </>
  );
}
