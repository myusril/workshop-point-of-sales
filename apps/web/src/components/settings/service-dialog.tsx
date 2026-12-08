"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Hammer, LoaderCircle, Pencil } from "lucide-react";
import type { ServiceCatalogueItem } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { createServiceAction, updateServiceAction } from "@/app/(backoffice)/settings/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ServiceDialogProps = {
  mode: "create" | "edit";
  service?: ServiceCatalogueItem;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  showIcon?: boolean;
};

function ServiceForm({
  mode,
  service,
  onDone,
}: {
  mode: "create" | "edit";
  service?: ServiceCatalogueItem;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createServiceAction : updateServiceAction;
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.push(`/settings/services?notice=${mode === "create" ? "created" : "updated"}`);
    }, 550);
    return () => clearTimeout(timer);
  }, [state, mode, onDone, router]);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {mode === "edit" && service ? (
        <input type="hidden" name="serviceId" value={service.id} />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="service-name">
          {messages.settings.services.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="service-name"
          name="name"
          placeholder={messages.settings.services.namePlaceholder}
          defaultValue={service?.name ?? ""}
          required
          aria-required
          aria-invalid={Boolean(fieldError(state, "name")) || undefined}
          aria-describedby={fieldError(state, "name") ? "name-error" : undefined}
          autoFocus
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="service-price">
          {messages.settings.services.defaultPrice}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="service-price"
          name="defaultPrice"
          inputMode="decimal"
          defaultValue={moneyInputValue(service?.defaultPrice)}
          required
          aria-required
          aria-invalid={Boolean(fieldError(state, "defaultPrice")) || undefined}
          aria-describedby={
            fieldError(state, "defaultPrice") ? "defaultPrice-error" : "service-price-hint"
          }
        />
        <p id="service-price-hint" className="text-xs text-muted-foreground">
          {messages.settings.services.defaultPriceHint}
        </p>
        <FieldError state={state} name="defaultPrice" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="service-sort-order">{messages.settings.services.sortOrder}</Label>
        <Input
          id="service-sort-order"
          name="sortOrder"
          inputMode="numeric"
          defaultValue={service?.sortOrder ?? 0}
          aria-invalid={Boolean(fieldError(state, "sortOrder")) || undefined}
          aria-describedby={
            fieldError(state, "sortOrder") ? "sortOrder-error" : "service-sort-order-hint"
          }
        />
        <p id="service-sort-order-hint" className="text-xs text-muted-foreground">
          {messages.settings.services.sortOrderHint}
        </p>
        <FieldError state={state} name="sortOrder" />
      </div>

      {mode === "edit" ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id="service-active"
            name="isActive"
            value="true"
            defaultChecked={service?.isActive ?? true}
          />
          <Label htmlFor="service-active">{messages.settings.services.isActive}</Label>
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
            messages.settings.services.submitAdd
          ) : (
            messages.settings.services.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function ServiceDialog({
  mode,
  service,
  triggerLabel,
  triggerVariant = "default",
  showIcon = false,
}: ServiceDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.settings.services.newService;
  const TriggerIcon = mode === "create" ? Hammer : Pencil;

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
            ? messages.settings.services.addTitle
            : messages.settings.services.editTitle
        }
        description={
          mode === "create"
            ? messages.settings.services.addDescription
            : messages.settings.services.editDescription
        }
      >
        {open ? <ServiceForm mode={mode} service={service} onDone={() => setOpen(false)} /> : null}
      </DialogShell>
    </>
  );
}
