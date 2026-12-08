"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus } from "lucide-react";
import type { Customer } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { createCustomerAction, updateCustomerAction } from "@/app/(backoffice)/customers/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type CustomerDialogProps = {
  mode: "create" | "edit";
  customer?: Customer;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  triggerClassName?: string;
  showIcon?: boolean;
};

type CustomerFormState = ActionState<{ id: string }>;

function CustomerForm({
  mode,
  customer,
  onDone,
}: {
  mode: "create" | "edit";
  customer?: Customer;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createCustomerAction : updateCustomerAction;
  const [state, formAction, pending] = useActionState<CustomerFormState, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      const id = state.data?.id ?? customer?.id;
      if (id) router.push(`/customers/${id}?notice=${mode === "create" ? "created" : "updated"}`);
      else router.refresh();
    }, 550);
    return () => clearTimeout(timer);
  }, [state, customer?.id, mode, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {mode === "edit" && customer ? (
        <input type="hidden" name="customerId" value={customer.id} />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="customer-name">
          {messages.customers.form.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="customer-name"
          name="name"
          defaultValue={customer?.name ?? ""}
          placeholder={messages.customers.form.namePlaceholder}
          autoComplete="name"
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
          aria-describedby={invalid("name") ? "name-error" : undefined}
          autoFocus
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="customer-phone">
          {messages.customers.form.phone}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="customer-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={customer?.phone ?? ""}
          placeholder={messages.customers.form.phonePlaceholder}
          autoComplete="tel"
          required
          aria-required
          aria-invalid={invalid("phone") || undefined}
          aria-describedby={cn("phone-hint", invalid("phone") && "phone-error")}
        />
        <p id="phone-hint" className="text-xs text-muted-foreground">
          {messages.customers.form.phoneHint}
        </p>
        <FieldError state={state} name="phone" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="customer-email">{messages.customers.form.email}</Label>
        <Input
          id="customer-email"
          name="email"
          type="email"
          inputMode="email"
          defaultValue={customer?.email ?? ""}
          placeholder={messages.customers.form.emailPlaceholder}
          autoComplete="email"
          aria-invalid={invalid("email") || undefined}
          aria-describedby={invalid("email") ? "email-error" : undefined}
        />
        <FieldError state={state} name="email" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="customer-address">{messages.customers.form.address}</Label>
        <Textarea
          id="customer-address"
          name="address"
          defaultValue={customer?.address ?? ""}
          placeholder={messages.customers.form.addressPlaceholder}
          autoComplete="street-address"
          aria-invalid={invalid("address") || undefined}
          aria-describedby={invalid("address") ? "address-error" : undefined}
        />
        <FieldError state={state} name="address" />
      </div>

      {state.status === "error" && state.existingCustomerId ? (
        <div className="space-y-2">
          <FormFeedback state={state} />
          <Button asChild variant="outline" size="sm">
            <Link href={`/customers/${state.existingCustomerId}`}>
              {messages.customers.form.openExisting}
            </Link>
          </Button>
        </div>
      ) : (
        <FormFeedback state={state} />
      )}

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
            messages.customers.form.submitCreate
          ) : (
            messages.customers.form.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function CustomerDialog({
  mode,
  customer,
  triggerLabel,
  triggerVariant = "default",
  triggerClassName,
  showIcon = false,
}: CustomerDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.customers.newCustomer;
  const TriggerIcon = mode === "create" ? Plus : Pencil;

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerVariant === "ghost" ? "sm" : "default"}
        className={
          triggerClassName ??
          (triggerVariant === "ghost" ? "h-8 min-h-8 px-2 font-medium" : undefined)
        }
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
            ? messages.customers.form.createTitle
            : messages.customers.form.editTitle
        }
        description={
          mode === "create"
            ? messages.customers.form.createDescription
            : messages.customers.form.editDescription
        }
      >
        {open ? (
          <CustomerForm mode={mode} customer={customer} onDone={() => setOpen(false)} />
        ) : null}
      </DialogShell>
    </>
  );
}
