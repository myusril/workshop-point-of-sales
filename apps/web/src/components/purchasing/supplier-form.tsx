"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import type { SupplierDetail } from "@workshop/contracts";
import { createSupplierAction, updateSupplierAction } from "@/app/(backoffice)/purchasing/actions";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type SupplierFormState = ActionState<{ id: string }>;

export function SupplierForm({
  mode,
  supplier,
  cancelHref,
}: {
  mode: "create" | "edit";
  supplier?: SupplierDetail;
  cancelHref: string;
}) {
  const router = useRouter();
  const action = mode === "create" ? createSupplierAction : updateSupplierAction;
  const [state, formAction, pending] = useActionState<SupplierFormState, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success" || !state.data?.id) return;
    const timer = setTimeout(() => {
      router.push(
        `/purchasing/suppliers/${state.data?.id}?notice=${
          mode === "create" ? "created" : "updated"
        }`,
      );
      router.refresh();
    }, 350);
    return () => clearTimeout(timer);
  }, [state, mode, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {mode === "edit" && supplier ? (
        <input type="hidden" name="supplierId" value={supplier.id} />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="supplier-name">
          {messages.purchasing.suppliers.form.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="supplier-name"
          name="name"
          defaultValue={supplier?.name ?? ""}
          placeholder={messages.purchasing.suppliers.form.namePlaceholder}
          maxLength={120}
          autoComplete="organization"
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
          aria-describedby={invalid("name") ? "name-error" : undefined}
          autoFocus
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="supplier-contact-name">
            {messages.purchasing.suppliers.form.contactName}
          </Label>
          <Input
            id="supplier-contact-name"
            name="contactName"
            defaultValue={supplier?.contactName ?? ""}
            placeholder={messages.purchasing.suppliers.form.contactNamePlaceholder}
            maxLength={120}
            autoComplete="name"
            aria-invalid={invalid("contactName") || undefined}
          />
          <FieldError state={state} name="contactName" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="supplier-phone">{messages.purchasing.suppliers.form.phone}</Label>
          <Input
            id="supplier-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={supplier?.phone ?? ""}
            placeholder={messages.purchasing.suppliers.form.phonePlaceholder}
            maxLength={32}
            autoComplete="tel"
            aria-invalid={invalid("phone") || undefined}
            aria-describedby="supplier-phone-hint"
          />
          <p id="supplier-phone-hint" className="text-xs text-muted-foreground">
            {messages.purchasing.suppliers.form.phoneHint}
          </p>
          <FieldError state={state} name="phone" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-email">{messages.purchasing.suppliers.form.email}</Label>
        <Input
          id="supplier-email"
          name="email"
          type="email"
          inputMode="email"
          defaultValue={supplier?.email ?? ""}
          placeholder={messages.purchasing.suppliers.form.emailPlaceholder}
          maxLength={254}
          autoComplete="email"
          aria-invalid={invalid("email") || undefined}
        />
        <FieldError state={state} name="email" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-address">{messages.purchasing.suppliers.form.address}</Label>
        <Textarea
          id="supplier-address"
          name="address"
          defaultValue={supplier?.address ?? ""}
          placeholder={messages.purchasing.suppliers.form.addressPlaceholder}
          maxLength={500}
          autoComplete="street-address"
          aria-invalid={invalid("address") || undefined}
        />
        <FieldError state={state} name="address" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-notes">{messages.purchasing.suppliers.form.notes}</Label>
        <Textarea
          id="supplier-notes"
          name="notes"
          defaultValue={supplier?.notes ?? ""}
          placeholder={messages.purchasing.suppliers.form.notesPlaceholder}
          maxLength={1000}
          aria-invalid={invalid("notes") || undefined}
        />
        <p className="text-xs text-muted-foreground">
          {messages.purchasing.suppliers.form.optionalHint}
        </p>
        <FieldError state={state} name="notes" />
      </div>

      <FormFeedback state={state} />

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href={cancelHref}>{messages.common.cancel}</Link>
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.saving}
            </>
          ) : mode === "create" ? (
            messages.purchasing.suppliers.form.submitCreate
          ) : (
            messages.purchasing.suppliers.form.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}
