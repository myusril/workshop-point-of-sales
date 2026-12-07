"use client";

import { useActionState, useState } from "react";
import { LoaderCircle, PackagePlus } from "lucide-react";
import { parseQuantity } from "@workshop/domain";
import type { PurchaseOrderDetail } from "@workshop/contracts";
import { createGoodsReceiptAction } from "@/app/(backoffice)/purchasing/actions";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormFeedback } from "@/components/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ReceiptState = ActionState<{ id: string; receiptNumber: string }>;

type Violation = {
  purchaseOrderLineId: string;
  partSku: string;
  ordered: string;
  received: string;
  requested: string;
  remaining: string;
};

function overReceiptViolations(state: ReceiptState): Violation[] | null {
  if (state.status !== "error" || state.code !== "RECEIPT_EXCEEDS_REMAINING") return null;
  if (typeof state.details !== "object" || state.details === null) return null;
  const details = state.details as { lines?: unknown };
  if (!Array.isArray(details.lines)) return null;
  return details.lines.filter((line): line is Violation => {
    if (typeof line !== "object" || line === null) return false;
    const record = line as Record<string, unknown>;
    return (
      typeof record.purchaseOrderLineId === "string" &&
      typeof record.partSku === "string" &&
      typeof record.ordered === "string" &&
      typeof record.received === "string" &&
      typeof record.requested === "string" &&
      typeof record.remaining === "string"
    );
  });
}

function quantityOverRemaining(value: string, remaining: string): boolean {
  if (value.trim() === "") return false;
  try {
    return parseQuantity(value.trim()) > parseQuantity(remaining);
  } catch {
    return false;
  }
}

function ReceiveForm({
  purchaseOrder,
  onDone,
}: {
  purchaseOrder: PurchaseOrderDetail;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<ReceiptState, FormData>(
    createGoodsReceiptAction,
    IDLE_ACTION_STATE,
  );
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [clientError, setClientError] = useState<string | null>(null);
  const violations = overReceiptViolations(state);

  const receivableLines = purchaseOrder.lines.filter((line) => parseQuantity(line.remaining) > 0n);

  function submitReceipt(formData: FormData) {
    const lines = receivableLines
      .map((line) => ({
        purchaseOrderLineId: line.id,
        quantityReceived: (quantities[line.id] ?? "").trim(),
      }))
      .filter((line) => line.quantityReceived !== "");
    if (lines.length === 0) {
      setClientError(messages.purchasing.orders.receive.noLines);
      return;
    }
    setClientError(null);
    formData.set("lines", JSON.stringify(lines));
    formAction(formData);
  }

  return (
    <form action={submitReceipt} className="space-y-4" noValidate>
      <input type="hidden" name="purchaseOrderId" value={purchaseOrder.id} />

      <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
        <p className="font-medium">{purchaseOrder.poNumber}</p>
        <p className="text-xs text-muted-foreground">{purchaseOrder.supplier.name}</p>
      </div>

      <Table aria-label={messages.purchasing.orders.receive.title}>
        <TableCaption>{messages.purchasing.orders.receive.title}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{messages.purchasing.orders.detail.columnPart}</TableHead>
            <TableHead className="text-right">
              {messages.purchasing.orders.receive.ordered}
            </TableHead>
            <TableHead className="text-right">
              {messages.purchasing.orders.receive.received}
            </TableHead>
            <TableHead className="text-right">
              {messages.purchasing.orders.receive.remaining}
            </TableHead>
            <TableHead className="text-right">
              {messages.purchasing.orders.receive.quantity}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {receivableLines.map((line) => {
            const value = quantities[line.id] ?? "";
            const over = quantityOverRemaining(value, line.remaining);
            return (
              <TableRow key={line.id}>
                <TableCell>
                  <p className="font-medium">{line.part.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{line.part.sku}</p>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatQuantity(line.quantityOrdered)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatQuantity(line.quantityReceived)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatQuantity(line.remaining)}
                </TableCell>
                <TableCell className="text-right">
                  <Label htmlFor={`receive-${line.id}`} className="sr-only">
                    {messages.purchasing.orders.receive.quantity} {line.part.sku}
                  </Label>
                  <Input
                    id={`receive-${line.id}`}
                    inputMode="decimal"
                    value={value}
                    placeholder="0"
                    aria-invalid={over || undefined}
                    aria-describedby={over ? `receive-${line.id}-error` : undefined}
                    onChange={(event) =>
                      setQuantities((current) => ({ ...current, [line.id]: event.target.value }))
                    }
                    className="ml-auto max-w-28 text-right tabular-nums"
                  />
                  {over ? (
                    <p
                      id={`receive-${line.id}-error`}
                      className="mt-1 text-xs font-medium text-destructive-text"
                    >
                      {messages.purchasing.orders.receive.exceedsInline.replace(
                        "{remaining}",
                        formatQuantity(line.remaining),
                      )}
                    </p>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="space-y-2">
        <Label htmlFor="receive-notes">{messages.purchasing.orders.form.notes}</Label>
        <Textarea
          id="receive-notes"
          name="notes"
          maxLength={1000}
          className="min-h-11"
          placeholder={messages.purchasing.orders.form.notesPlaceholder}
        />
      </div>

      {clientError ? (
        <Alert variant="error" role="alert">
          {clientError}
        </Alert>
      ) : null}

      {violations ? (
        <Alert
          variant="error"
          role="alert"
          title={messages.purchasing.orders.receive.exceedsServer}
        >
          <ul className="list-disc space-y-1 pl-4">
            {violations.map((line) => (
              <li key={line.purchaseOrderLineId}>
                {messages.purchasing.orders.receive.lineDetail
                  .replace("{sku}", line.partSku)
                  .replace("{requested}", formatQuantity(line.requested))
                  .replace("{remaining}", formatQuantity(line.remaining))}
              </li>
            ))}
          </ul>
        </Alert>
      ) : (
        <FormFeedback state={state} />
      )}

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button
          type="submit"
          disabled={pending || receivableLines.length === 0}
          aria-busy={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.saving}
            </>
          ) : (
            messages.purchasing.orders.receive.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function ReceiveDialog({ purchaseOrder }: { purchaseOrder: PurchaseOrderDetail }) {
  const [open, setOpen] = useState(false);
  const remaining = purchaseOrder.lines.some((line) => parseQuantity(line.remaining) > 0n);

  if (!remaining) return null;

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <PackagePlus className="size-4" aria-hidden />
        {messages.purchasing.orders.detail.receive}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={messages.purchasing.orders.receive.title}
        description={messages.purchasing.orders.receive.description}
        size="xl"
      >
        {open ? <ReceiveForm purchaseOrder={purchaseOrder} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}
