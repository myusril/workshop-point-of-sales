"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import type { StockRow } from "@workshop/contracts";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { formatMoney, formatQuantity, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { adjustStockAction } from "@/app/(backoffice)/inventory/actions";
import { FormFeedback } from "@/components/form-feedback";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type AdjustState = ActionState<{ partId: string; quantityOnHand: string }>;

function stockConflict(state: AdjustState): { requested: string; available: string } | null {
  if (state.status !== "error" || state.code !== "STOCK_INSUFFICIENT") return null;
  if (typeof state.details !== "object" || state.details === null) return null;
  const details = state.details as Record<string, unknown>;
  if (typeof details.requested !== "string" || typeof details.available !== "string") return null;
  return { requested: details.requested, available: details.available };
}

function AdjustForm({ row, onDone }: { row: StockRow; onDone: () => void }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<AdjustState, FormData>(
    adjustStockAction,
    IDLE_ACTION_STATE,
  );
  const conflict = stockConflict(state);

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.refresh();
    }, 800);
    return () => clearTimeout(timer);
  }, [state, onDone, router]);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="partId" value={row.part.id} />

      <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
        <p className="font-medium">{row.part.name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span className="tabular-nums">{row.part.sku}</span> · {messages.inventory.adjust.current}
          :{" "}
          <span className="font-medium tabular-nums text-foreground">
            {formatQuantity(row.quantityOnHand)}
          </span>{" "}
          {row.part.unit}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="stock-delta">
          {messages.inventory.adjust.delta}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="stock-delta"
          name="quantityDelta"
          inputMode="decimal"
          placeholder={messages.inventory.adjust.deltaPlaceholder}
          required
          aria-required
          aria-describedby="stock-delta-hint"
          autoFocus
        />
        <p id="stock-delta-hint" className="text-xs text-muted-foreground">
          {messages.inventory.adjust.deltaHint}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="stock-unit-cost">
          {messages.inventory.adjust.unitCost}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="stock-unit-cost"
          name="unitCost"
          inputMode="decimal"
          defaultValue={moneyInputValue(row.part.costPrice)}
          required
          aria-required
          aria-describedby="stock-unit-cost-hint"
        />
        <p id="stock-unit-cost-hint" className="text-xs text-muted-foreground">
          {messages.inventory.adjust.unitCostHint} ({formatMoney(row.part.costPrice)})
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="stock-reason">
          {messages.inventory.adjust.reason}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Textarea
          id="stock-reason"
          name="reason"
          minLength={5}
          maxLength={500}
          required
          aria-required
          aria-describedby="stock-reason-hint"
        />
        <p id="stock-reason-hint" className="text-xs text-muted-foreground">
          {messages.inventory.adjust.reasonHint}
        </p>
      </div>

      {conflict ? (
        <StatusAlert tone="error" title={messages.inventory.adjust.insufficientTitle}>
          {messages.inventory.adjust.insufficientDescription
            .replace("{available}", formatQuantity(conflict.available))
            .replace("{requested}", formatQuantity(conflict.requested))}
        </StatusAlert>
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
          ) : (
            messages.inventory.adjust.submit
          )}
        </Button>
      </div>
    </form>
  );
}

export function StockAdjustDialog({ row }: { row: StockRow }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="size-4" aria-hidden />
        {messages.inventory.stock.adjust}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.inventory.adjust.title}
        description={messages.inventory.adjust.description}
        size="lg"
      >
        {open ? <AdjustForm row={row} onDone={() => setOpen(false)} /> : null}
      </DialogShell>
    </>
  );
}
