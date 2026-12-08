"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus } from "lucide-react";
import type { Part } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { createPartAction, updatePartAction } from "@/app/(backoffice)/inventory/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PartDialogProps = {
  mode: "create" | "edit";
  part?: Part;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  showIcon?: boolean;
};

function PartForm({
  mode,
  part,
  onDone,
}: {
  mode: "create" | "edit";
  part?: Part;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createPartAction : updatePartAction;
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.refresh();
    }, 550);
    return () => clearTimeout(timer);
  }, [state, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {mode === "edit" && part ? <input type="hidden" name="partId" value={part.id} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="part-sku">
            {messages.inventory.partForm.sku}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="part-sku"
            name="sku"
            defaultValue={part?.sku ?? ""}
            placeholder={messages.inventory.partForm.skuPlaceholder}
            required
            aria-required
            aria-invalid={invalid("sku") || undefined}
            autoFocus
          />
          <FieldError state={state} name="sku" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="part-unit">
            {messages.inventory.partForm.unit}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="part-unit"
            name="unit"
            defaultValue={part?.unit ?? ""}
            placeholder={messages.inventory.partForm.unitPlaceholder}
            required
            aria-required
            aria-invalid={invalid("unit") || undefined}
          />
          <FieldError state={state} name="unit" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="part-name">
          {messages.inventory.partForm.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="part-name"
          name="name"
          defaultValue={part?.name ?? ""}
          placeholder={messages.inventory.partForm.namePlaceholder}
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="part-cost">
            {messages.inventory.partForm.costPrice}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="part-cost"
            name="costPrice"
            inputMode="decimal"
            defaultValue={moneyInputValue(part?.costPrice)}
            placeholder={messages.inventory.partForm.costPricePlaceholder}
            required
            aria-required
            aria-invalid={invalid("costPrice") || undefined}
            aria-describedby="part-cost-hint"
          />
          <p id="part-cost-hint" className="text-xs text-muted-foreground">
            {messages.inventory.partForm.costPriceHint}
          </p>
          <FieldError state={state} name="costPrice" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="part-selling">
            {messages.inventory.partForm.sellingPrice}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="part-selling"
            name="sellingPrice"
            inputMode="decimal"
            defaultValue={moneyInputValue(part?.sellingPrice)}
            placeholder={messages.inventory.partForm.sellingPricePlaceholder}
            required
            aria-required
            aria-invalid={invalid("sellingPrice") || undefined}
          />
          <FieldError state={state} name="sellingPrice" />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="part-active"
          name="isActive"
          value="true"
          defaultChecked={part ? part.isActive : true}
        />
        <Label htmlFor="part-active">{messages.inventory.partForm.isActive}</Label>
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
            messages.inventory.partForm.submitCreate
          ) : (
            messages.inventory.partForm.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function PartDialog({
  mode,
  part,
  triggerLabel,
  triggerVariant = "default",
  showIcon = false,
}: PartDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.inventory.catalogue.newPart;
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
            ? messages.inventory.partForm.createTitle
            : messages.inventory.partForm.editTitle
        }
        description={
          mode === "create"
            ? messages.inventory.partForm.createDescription
            : messages.inventory.partForm.editDescription
        }
        size="lg"
      >
        {open ? <PartForm mode={mode} part={part} onDone={() => setOpen(false)} /> : null}
      </DialogShell>
    </>
  );
}
