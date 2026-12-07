"use client";

import { useActionState, useState } from "react";
import { Ban, LoaderCircle } from "lucide-react";
import type { PaymentMethod } from "@workshop/contracts";
import { voidTransactionAction } from "@/app/(backoffice)/transactions/actions";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormFeedback } from "@/components/form-feedback";

type VoidState = ActionState<{ id: string }>;

const methods: PaymentMethod[] = ["cash", "transfer", "qris", "debit", "credit"];

function VoidForm({
  transactionId,
  paidAmount,
  onDone,
}: {
  transactionId: string;
  paidAmount: string;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<VoidState, FormData>(
    voidTransactionAction,
    IDLE_ACTION_STATE,
  );
  const refundRequired = Number(paidAmount) > 0;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="transactionId" value={transactionId} />

      <StatusAlert tone="error">{messages.transactions.void.warning}</StatusAlert>

      <div className="space-y-1.5">
        <Label htmlFor="void-reason">
          {messages.transactions.void.reason}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Textarea
          id="void-reason"
          name="reason"
          minLength={10}
          maxLength={500}
          required
          aria-required
          aria-describedby="void-reason-hint"
          autoFocus
        />
        <p id="void-reason-hint" className="text-xs text-muted-foreground">
          {messages.transactions.void.reasonHint}
        </p>
      </div>

      {refundRequired ? (
        <fieldset className="space-y-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">
            {messages.transactions.void.refundTitle}
          </legend>
          <p className="text-xs text-muted-foreground">
            {messages.transactions.void.refundDescription}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="void-refund-method">
              {messages.transactions.void.refundMethod}
              <span className="ml-1 text-destructive-text" aria-hidden>
                *
              </span>
            </Label>
            <Select name="refundMethod" required>
              <SelectTrigger id="void-refund-method" aria-required className="h-10 w-full">
                <SelectValue placeholder={messages.transactions.void.refundMethodPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {methods.map((method) => (
                  <SelectItem key={method} value={method}>
                    {messages.transactions.paymentMethods[method]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="void-refund-reference">
              {messages.transactions.void.refundReference}
              <span className="ml-1 text-destructive-text" aria-hidden>
                *
              </span>
            </Label>
            <Input
              id="void-refund-reference"
              name="refundReference"
              maxLength={120}
              required
              aria-required
              aria-describedby="void-refund-reference-hint"
            />
            <p id="void-refund-reference-hint" className="text-xs text-muted-foreground">
              {messages.transactions.void.refundReferenceHint}
            </p>
          </div>
        </fieldset>
      ) : null}

      <FormFeedback state={state} />

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button type="submit" variant="destructive" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.transactions.void.submitting}
            </>
          ) : (
            messages.transactions.void.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function VoidDialog({
  transactionId,
  paidAmount,
}: {
  transactionId: string;
  paidAmount: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        <Ban className="size-4" aria-hidden />
        {messages.transactions.detail.voidAction}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.transactions.void.title}
        description={messages.transactions.void.description}
      >
        {open ? (
          <VoidForm
            transactionId={transactionId}
            paidAmount={paidAmount}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogShell>
    </>
  );
}
