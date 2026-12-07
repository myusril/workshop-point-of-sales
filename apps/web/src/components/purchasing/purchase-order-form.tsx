"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { calculatePurchaseOrderLineTotal, formatMoney, parseMoney } from "@workshop/domain";
import { createPurchaseOrderAction } from "@/app/(backoffice)/purchasing/actions";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { formatMoney as displayMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, FormFeedback } from "@/components/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type SupplierOption = { id: string; name: string };
export type PartOption = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: string;
};

type OrderLine = {
  key: string;
  partId: string;
  quantity: string;
  unitCost: string;
};

type OrderState = ActionState<{ id: string; poNumber: string }>;

function newLine(key: string): OrderLine {
  return { key, partId: "", quantity: "1", unitCost: "" };
}

function lineTotalCents(line: OrderLine): bigint | null {
  if (!line.partId || !line.quantity || !line.unitCost) return null;
  try {
    const formatted = calculatePurchaseOrderLineTotal(line.quantity, line.unitCost);
    return parseMoney(formatted);
  } catch {
    return null;
  }
}

export function PurchaseOrderForm({
  suppliers,
  parts,
}: {
  suppliers: SupplierOption[];
  parts: PartOption[];
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<OrderState, FormData>(
    createPurchaseOrderAction,
    IDLE_ACTION_STATE,
  );
  const [lines, setLines] = useState<OrderLine[]>([newLine("line-0")]);
  const nextLineKey = useRef(1);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== "success" || !state.data?.id) return;
    const timer = setTimeout(() => {
      router.push(`/purchasing/purchase-orders/${state.data?.id}?notice=created`);
      router.refresh();
    }, 400);
    return () => clearTimeout(timer);
  }, [state, router]);

  const selected = new Set(lines.map((line) => line.partId).filter(Boolean));
  const duplicateIds = new Set<string>();
  const seen = new Set<string>();
  for (const line of lines) {
    if (!line.partId) continue;
    if (seen.has(line.partId)) duplicateIds.add(line.partId);
    seen.add(line.partId);
  }

  const totalCents = lines.reduce((sum, line) => {
    const cents = lineTotalCents(line);
    return cents === null ? sum : sum + cents;
  }, 0n);
  const completeLines = lines.every(
    (line) => line.partId && line.quantity.trim() !== "" && line.unitCost.trim() !== "",
  );
  const canSubmit = !pending && duplicateIds.size === 0 && completeLines;

  function updateLine(key: string, patch: Partial<OrderLine>) {
    setClientError(null);
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setClientError(null);
    const key = `line-${nextLineKey.current}`;
    nextLineKey.current += 1;
    setLines((current) => [...current, newLine(key)]);
  }

  function removeLine(key: string) {
    setClientError(null);
    setLines((current) => (current.length === 1 ? current : current.filter((l) => l.key !== key)));
  }

  function submitLines(formData: FormData) {
    if (duplicateIds.size > 0) {
      setClientError(messages.purchasing.orders.form.duplicatePart);
      return;
    }
    if (!completeLines) {
      setClientError(messages.purchasing.orders.form.linesRequired);
      return;
    }
    formData.set(
      "lines",
      JSON.stringify(
        lines.map((line) => ({
          partId: line.partId,
          quantityOrdered: line.quantity.trim(),
          unitCost: line.unitCost.trim(),
        })),
      ),
    );
    formAction(formData);
  }

  if (suppliers.length === 0 || parts.length === 0) {
    return (
      <div className="space-y-4">
        <Alert variant="warning">
          {suppliers.length === 0
            ? messages.purchasing.orders.form.emptySuppliers
            : messages.purchasing.orders.form.emptyParts}
        </Alert>
        <Button asChild variant="outline">
          <Link href="/purchasing/purchase-orders">
            {messages.purchasing.orders.detail.backToList}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={submitLines} className="space-y-6" noValidate>
      <Alert variant="warning">{messages.purchasing.orders.form.finalNotice}</Alert>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="po-supplier">
            {messages.purchasing.orders.form.supplier}
            <span className="ml-1 text-destructive-text" aria-hidden>
              *
            </span>
          </Label>
          <Select
            id="po-supplier"
            name="supplierId"
            required
            aria-required
            aria-invalid={Boolean(fieldError(state, "supplierId")) || undefined}
            defaultValue=""
          >
            <option value="" disabled>
              {messages.purchasing.orders.form.supplierPlaceholder}
            </option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </Select>
          <FieldError state={state} name="supplierId" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="po-notes">{messages.purchasing.orders.form.notes}</Label>
          <Textarea
            id="po-notes"
            name="notes"
            maxLength={1000}
            placeholder={messages.purchasing.orders.form.notesPlaceholder}
            className="min-h-11"
          />
          <FieldError state={state} name="notes" />
        </div>
      </div>

      <section aria-labelledby="po-lines-title" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="po-lines-title" className="text-sm font-semibold">
            {messages.purchasing.orders.form.linesTitle}
          </h2>
          <Button type="button" variant="outline" size="sm" onClick={addLine}>
            <Plus className="size-4" aria-hidden />
            {messages.purchasing.orders.form.addLine}
          </Button>
        </div>

        <div className="space-y-3">
          {lines.map((line, index) => {
            const duplicate = duplicateIds.has(line.partId);
            const cents = lineTotalCents(line);
            const selectedPart = parts.find((part) => part.id === line.partId);
            return (
              <div
                key={line.key}
                className="rounded-xl border bg-card p-4 shadow-sm"
                role="group"
                aria-label={`${messages.purchasing.orders.form.linesTitle} ${index + 1}`}
              >
                <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor={`po-part-${line.key}`}>
                      {messages.purchasing.orders.form.part}
                    </Label>
                    <Select
                      id={`po-part-${line.key}`}
                      value={line.partId}
                      aria-invalid={duplicate || undefined}
                      onChange={(event) => {
                        const partId = event.target.value;
                        const part = parts.find((item) => item.id === partId);
                        updateLine(line.key, {
                          partId,
                          ...(part ? { unitCost: moneyInputValue(part.costPrice) } : {}),
                        });
                      }}
                    >
                      <option value="">{messages.purchasing.orders.form.partPlaceholder}</option>
                      {parts.map((part) => (
                        <option
                          key={part.id}
                          value={part.id}
                          disabled={part.id !== line.partId && selected.has(part.id)}
                        >
                          {part.sku} · {part.name}
                        </option>
                      ))}
                    </Select>
                    {duplicate ? (
                      <p className="text-xs font-medium text-destructive-text">
                        {messages.purchasing.orders.form.duplicatePart}
                      </p>
                    ) : null}
                    <FieldError state={state} name={`lines.${index}.partId`} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`po-quantity-${line.key}`}>
                      {messages.purchasing.orders.form.quantity}
                    </Label>
                    <Input
                      id={`po-quantity-${line.key}`}
                      inputMode="decimal"
                      value={line.quantity}
                      onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                      aria-invalid={
                        Boolean(fieldError(state, `lines.${index}.quantityOrdered`)) || undefined
                      }
                    />
                    <FieldError state={state} name={`lines.${index}.quantityOrdered`} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`po-cost-${line.key}`}>
                      {messages.purchasing.orders.form.unitCost}
                    </Label>
                    <Input
                      id={`po-cost-${line.key}`}
                      inputMode="decimal"
                      value={line.unitCost}
                      onChange={(event) => updateLine(line.key, { unitCost: event.target.value })}
                      aria-invalid={
                        Boolean(fieldError(state, `lines.${index}.unitCost`)) || undefined
                      }
                    />
                    <FieldError state={state} name={`lines.${index}.unitCost`} />
                  </div>

                  <div className="flex items-end justify-between gap-3 lg:flex-col lg:items-end lg:justify-end">
                    <div className="min-w-24 text-right">
                      <p className="text-xs text-muted-foreground">
                        {messages.purchasing.orders.form.lineTotal}
                      </p>
                      <p className="text-sm font-semibold tabular-nums">
                        {cents === null
                          ? messages.common.notAvailable
                          : displayMoney(formatMoney(cents))}
                      </p>
                      {selectedPart ? (
                        <p className="text-xs text-muted-foreground">/{selectedPart.unit}</p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={messages.purchasing.orders.form.removeLine.replace(
                        "{number}",
                        String(index + 1),
                      )}
                      disabled={lines.length === 1}
                      onClick={() => removeLine(line.key)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <FieldError state={state} name="lines" />
      </section>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{messages.purchasing.orders.form.total}</p>
          <p className="text-2xl font-semibold tabular-nums">
            {displayMoney(formatMoney(totalCents))}
          </p>
        </div>
        <p className="max-w-md text-xs text-muted-foreground">
          {messages.purchasing.orders.form.totalHint}
        </p>
      </div>

      {clientError ? (
        <Alert variant="error" role="alert">
          {clientError}
        </Alert>
      ) : null}
      <FormFeedback state={state} />

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/purchasing/purchase-orders">{messages.common.cancel}</Link>
        </Button>
        <Button type="submit" disabled={!canSubmit} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.saving}
            </>
          ) : (
            messages.purchasing.orders.form.submit
          )}
        </Button>
      </div>
    </form>
  );
}
