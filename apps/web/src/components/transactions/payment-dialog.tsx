"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, LoaderCircle, Plus } from "lucide-react";
import type { PaymentCreateResponse, PaymentMethod } from "@workshop/contracts";
import { addTransactionPaymentAction } from "@/app/(backoffice)/transactions/actions";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { formatMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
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
import { FormFeedback } from "@/components/form-feedback";

type PaymentState = ActionState<PaymentCreateResponse["data"]>;

const methods: PaymentMethod[] = ["cash", "transfer", "qris", "debit", "credit"];

function PaymentForm({
  transactionId,
  balance,
  onDone,
}: {
  transactionId: string;
  balance: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<PaymentState, FormData>(
    addTransactionPaymentAction,
    IDLE_ACTION_STATE,
  );
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState(moneyInputValue(balance));
  const [tendered, setTendered] = useState(moneyInputValue(balance));

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.replace(`/transactions/${transactionId}?notice=payment`, { scroll: false });
    }, 600);
    return () => clearTimeout(timer);
  }, [state, onDone, router, transactionId]);

  const change = Math.max(0, Number(tendered || "0") - Number(amount || "0"));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="transactionId" value={transactionId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <div className="space-y-1.5">
        <Label htmlFor="payment-method">{messages.transactions.payment.method}</Label>
        <Select
          name="method"
          value={method}
          onValueChange={(value) => {
            const next = value as PaymentMethod;
            setMethod(next);
            if (next !== "cash") setTendered("");
          }}
          required
        >
          <SelectTrigger id="payment-method" className="h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {methods.map((value) => (
              <SelectItem key={value} value={value}>
                {messages.transactions.paymentMethods[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment-amount">
          {messages.transactions.payment.amount}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="payment-amount"
          name="amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
          aria-required
          aria-describedby="payment-amount-hint"
          autoFocus
        />
        <p id="payment-amount-hint" className="text-xs text-muted-foreground">
          {messages.transactions.payment.amountHint}
        </p>
      </div>

      {method === "cash" ? (
        <div className="space-y-1.5">
          <Label htmlFor="payment-tendered">
            {messages.transactions.payment.tendered}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Input
            key="payment-tendered"
            id="payment-tendered"
            name="tenderedAmount"
            inputMode="decimal"
            value={tendered}
            onChange={(event) => setTendered(event.target.value)}
            required
            aria-required
            aria-describedby="payment-tendered-hint"
          />
          <p id="payment-tendered-hint" className="text-xs text-muted-foreground">
            {messages.transactions.payment.tenderedHint}
          </p>
          {change > 0 ? (
            <p className="text-sm font-medium tabular-nums" aria-live="polite">
              {messages.transactions.payment.changePreview.replace(
                "{change}",
                formatMoney(change.toFixed(2)),
              )}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="payment-reference">{messages.transactions.payment.reference}</Label>
          <Input
            key="payment-reference"
            id="payment-reference"
            name="reference"
            maxLength={120}
            aria-describedby="payment-reference-hint"
          />
          <p id="payment-reference-hint" className="text-xs text-muted-foreground">
            {messages.transactions.payment.referenceHint}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
        <span className="text-muted-foreground">{messages.transactions.payment.balanceLabel}</span>
        <span className="font-semibold tabular-nums">{formatMoney(balance)}</span>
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
              {messages.transactions.payment.submitting}
            </>
          ) : (
            messages.transactions.payment.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function PaymentDialog({
  transactionId,
  balance,
}: {
  transactionId: string;
  balance: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        {messages.transactions.detail.addPayment}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.transactions.payment.title}
        description={messages.transactions.payment.description.replace(
          "{balance}",
          formatMoney(balance),
        )}
      >
        {open ? (
          <PaymentForm
            transactionId={transactionId}
            balance={balance}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogShell>
    </>
  );
}

export function PaymentEmptyNotice() {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Banknote className="size-4" aria-hidden />
      {messages.transactions.payment.noBalance}
    </p>
  );
}
