"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, LoaderCircle } from "lucide-react";
import type { PurchaseOrderDetail } from "@workshop/contracts";
import { createSupplierInvoiceAction } from "@/app/(backoffice)/purchasing/actions";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { formatMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { FieldError, FormFeedback } from "@/components/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type InvoiceState = ActionState<{ id: string; invoiceNumber: string }>;

function InvoiceForm({
  purchaseOrder,
  today,
  onDone,
}: {
  purchaseOrder: PurchaseOrderDetail;
  today: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<InvoiceState, FormData>(
    createSupplierInvoiceAction,
    IDLE_ACTION_STATE,
  );
  const [issuedAt, setIssuedAt] = useState(today);

  useEffect(() => {
    if (state.status !== "success" || !state.data?.id) return;
    const timer = setTimeout(() => {
      onDone();
      router.push(`/purchasing/payables/${state.data?.id}?notice=created`);
      router.refresh();
    }, 500);
    return () => clearTimeout(timer);
  }, [state, onDone, router]);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="purchaseOrderId" value={purchaseOrder.id} />
      <input type="hidden" name="supplierId" value={purchaseOrder.supplier.id} />

      <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
        <p className="font-medium">{purchaseOrder.poNumber}</p>
        <p className="text-xs text-muted-foreground">
          {purchaseOrder.supplier.name} · {formatMoney(purchaseOrder.total)}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="invoice-number">
          {messages.purchasing.payables.create.invoiceNumber}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="invoice-number"
          name="invoiceNumber"
          maxLength={64}
          required
          aria-required
          aria-invalid={Boolean(fieldError(state, "invoiceNumber")) || undefined}
          aria-describedby="invoice-number-hint"
          placeholder={messages.purchasing.payables.create.invoiceNumberPlaceholder}
          autoFocus
        />
        <p id="invoice-number-hint" className="text-xs text-muted-foreground">
          {messages.purchasing.payables.create.invoiceNumberHint}
        </p>
        <FieldError state={state} name="invoiceNumber" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="invoice-issued">{messages.purchasing.payables.create.issuedAt}</Label>
          <Input
            id="invoice-issued"
            name="issuedAt"
            type="date"
            value={issuedAt}
            onChange={(event) => setIssuedAt(event.target.value)}
            aria-invalid={Boolean(fieldError(state, "issuedAt")) || undefined}
          />
          <FieldError state={state} name="issuedAt" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="invoice-due">
            {messages.purchasing.payables.create.dueDate}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            id="invoice-due"
            name="dueDate"
            type="date"
            min={issuedAt}
            defaultValue={today}
            required
            aria-required
            aria-invalid={Boolean(fieldError(state, "dueDate")) || undefined}
          />
          <FieldError state={state} name="dueDate" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="invoice-total">
          {messages.purchasing.payables.create.total}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="invoice-total"
          name="total"
          inputMode="decimal"
          defaultValue={moneyInputValue(purchaseOrder.total)}
          required
          aria-required
          aria-invalid={Boolean(fieldError(state, "total")) || undefined}
          aria-describedby="invoice-total-hint"
        />
        <p id="invoice-total-hint" className="text-xs text-muted-foreground">
          {messages.purchasing.payables.create.totalHint}
        </p>
        <FieldError state={state} name="total" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="invoice-notes">{messages.purchasing.payables.create.notes}</Label>
        <Textarea id="invoice-notes" name="notes" maxLength={1000} className="min-h-11" />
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
          ) : (
            messages.purchasing.payables.create.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function CreatePayableDialog({
  purchaseOrder,
  today,
}: {
  purchaseOrder: PurchaseOrderDetail;
  today: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <FilePlus2 className="size-4" aria-hidden />
        {messages.purchasing.orders.detail.createPayable}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.purchasing.payables.create.title}
        description={messages.purchasing.payables.create.description}
        size="lg"
      >
        {open ? (
          <InvoiceForm purchaseOrder={purchaseOrder} today={today} onDone={() => setOpen(false)} />
        ) : null}
      </DialogShell>
    </>
  );
}
