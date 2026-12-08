"use client";

import { useActionState, useState } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { parseMoney } from "@workshop/domain";
import type { SupplierPaymentResponse } from "@workshop/contracts";
import { recordSupplierPaymentAction } from "@/app/(backoffice)/purchasing/actions";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { formatMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { FieldError, FormFeedback } from "@/components/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type PaymentState = ActionState<SupplierPaymentResponse["data"]>;

const methods = ["cash", "transfer", "qris", "debit", "credit"] as const;

function exceedsOutstanding(amount: string, outstanding: string): boolean {
  if (amount.trim() === "") return false;
  try {
    return parseMoney(amount.trim()) > parseMoney(outstanding);
  } catch {
    return false;
  }
}

function PaymentForm({
  supplierInvoiceId,
  invoiceNumber,
  outstanding,
  idempotencyKey,
  onDone,
}: {
  supplierInvoiceId: string;
  invoiceNumber: string;
  outstanding: string;
  idempotencyKey: string;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<PaymentState, FormData>(
    recordSupplierPaymentAction,
    IDLE_ACTION_STATE,
  );
  const [amount, setAmount] = useState(moneyInputValue(outstanding));
  const over = exceedsOutstanding(amount, outstanding);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="supplierInvoiceId" value={supplierInvoiceId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
        <p className="font-medium">{invoiceNumber}</p>
        <p className="text-xs text-muted-foreground">
          {messages.purchasing.payables.payment.outstanding}:{" "}
          <span className="font-semibold tabular-nums text-foreground">
            {formatMoney(outstanding)}
          </span>
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-payment-amount">
          {messages.purchasing.payables.payment.amount}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="supplier-payment-amount"
          name="amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
          aria-required
          aria-invalid={over || Boolean(fieldError(state, "amount")) || undefined}
          aria-describedby={over ? "supplier-payment-amount-error" : undefined}
          autoFocus
        />
        {over ? (
          <p
            id="supplier-payment-amount-error"
            className="text-xs font-medium text-destructive-text"
          >
            {messages.purchasing.payables.payment.overpayInline.replace(
              "{outstanding}",
              formatMoney(outstanding),
            )}
          </p>
        ) : null}
        <FieldError state={state} name="amount" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-payment-method">
          {messages.purchasing.payables.payment.method}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Select name="method" defaultValue="transfer" required>
          <SelectTrigger
            id="supplier-payment-method"
            aria-required
            aria-invalid={Boolean(fieldError(state, "method")) || undefined}
            className="h-10 w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {methods.map((method) => (
              <SelectItem key={method} value={method}>
                {messages.transactions.paymentMethods[method]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError state={state} name="method" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplier-payment-reference">
          {messages.purchasing.payables.payment.reference}
        </Label>
        <Input
          id="supplier-payment-reference"
          name="reference"
          maxLength={120}
          aria-invalid={Boolean(fieldError(state, "reference")) || undefined}
          aria-describedby="supplier-payment-reference-hint"
        />
        <p id="supplier-payment-reference-hint" className="text-xs text-muted-foreground">
          {messages.purchasing.payables.payment.referenceHint}
        </p>
        <FieldError state={state} name="reference" />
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
            messages.purchasing.payables.payment.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function SupplierPaymentDialog({
  supplierInvoiceId,
  invoiceNumber,
  outstanding,
  idempotencyKey,
}: {
  supplierInvoiceId: string;
  invoiceNumber: string;
  outstanding: string;
  idempotencyKey: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        {messages.purchasing.payables.detail.recordPayment}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.purchasing.payables.payment.title}
        description={messages.purchasing.payables.payment.description.replace(
          "{outstanding}",
          formatMoney(outstanding),
        )}
        size="lg"
      >
        {open ? (
          <PaymentForm
            supplierInvoiceId={supplierInvoiceId}
            invoiceNumber={invoiceNumber}
            outstanding={outstanding}
            idempotencyKey={idempotencyKey}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogShell>
    </>
  );
}
