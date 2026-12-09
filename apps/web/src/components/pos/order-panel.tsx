"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  LoaderCircle,
  Minus,
  Plus,
  ReceiptText,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { Mechanic, StockRow } from "@workshop/contracts";
import {
  type CustomerOption,
  type PreviewTotals,
  type VehicleOption,
} from "@/app/(backoffice)/transactions/actions";
import type { ActionState } from "@/lib/action-result";
import { formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { EmptyState } from "@/components/empty-state";
import { FormFeedback } from "@/components/form-feedback";
import { StatusAlert } from "@/components/status-alert";
import { CustomerVehiclePicker } from "@/components/transactions/customer-vehicle-picker";
import type { LineDraft } from "@/components/transactions/line-draft";
import { TotalsPanel } from "@/components/transactions/totals-panel";
import { LineDetailDialog } from "@/components/pos/line-detail-dialog";

const copy = messages.transactions.create;
const reasonCodes = copy.reasonCodes;

export type Shortage = { part: StockRow; requested: number; available: number };

export type OrderPanelProps = {
  initialCustomers: CustomerOption[];
  customer: CustomerOption | null;
  vehicle: VehicleOption | null;
  vehicleId: string;
  onCustomerChange: (customer: CustomerOption | null) => void;
  onVehicleChange: (vehicle: VehicleOption | null) => void;
  lines: LineDraft[];
  lineTotals: string[];
  cartTotal: string | null;
  parts: StockRow[];
  mechanics: Mechanic[];
  canOverride: boolean;
  onChange: (index: number, patch: Partial<LineDraft>) => void;
  onRemove: (index: number) => void;
  onAddManualLabour: () => void;
  transactionDiscount: string;
  onTransactionDiscountChange: (value: string) => void;
  discountReasonCode: string;
  onDiscountReasonCodeChange: (value: string) => void;
  odometer: string;
  onOdometerChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  stockOverrideReason: string;
  onStockOverrideReasonChange: (value: string) => void;
  shortages: Shortage[];
  missingReason: boolean;
  discountReasonMissing: boolean;
  stockOverrideMissing: boolean;
  totals: PreviewTotals | null;
  previewable: boolean;
  previewPending: boolean;
  state: ActionState<{ id: string }>;
  fieldErrors: string[];
  pending: boolean;
  ready: boolean;
};

function vehicleLabel(vehicle: VehicleOption): string {
  return [vehicle.plateNumber, vehicle.make, vehicle.model].filter(Boolean).join(" · ");
}

export function OrderPanel({
  initialCustomers,
  customer,
  vehicle,
  vehicleId,
  onCustomerChange,
  onVehicleChange,
  lines,
  lineTotals,
  cartTotal,
  parts,
  mechanics,
  canOverride,
  onChange,
  onRemove,
  onAddManualLabour,
  transactionDiscount,
  onTransactionDiscountChange,
  discountReasonCode,
  onDiscountReasonCodeChange,
  odometer,
  onOdometerChange,
  notes,
  onNotesChange,
  stockOverrideReason,
  onStockOverrideReasonChange,
  shortages,
  missingReason,
  discountReasonMissing,
  stockOverrideMissing,
  totals,
  previewable,
  previewPending,
  state,
  fieldErrors,
  pending,
  ready,
}: OrderPanelProps) {
  const [customerOpen, setCustomerOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const customerTriggerRef = useRef<HTMLButtonElement>(null);
  const lineTriggerRef = useRef<HTMLButtonElement | null>(null);

  const editingIndex = lines.findIndex((line) => line.key === editingKey);
  const editingLine = editingIndex >= 0 ? (lines[editingIndex] ?? null) : null;

  function stepQuantity(index: number, delta: number) {
    const parsed = Number(lines[index]?.quantity || "1");
    const next = Number.isFinite(parsed) ? Math.max(1, parsed + delta) : 1;
    onChange(index, { quantity: String(next) });
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {messages.pos.customerHeading}
          </h2>
          {customer ? (
            <>
              <p className="truncate text-base font-semibold">{customer.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[customer.phone, vehicle ? vehicleLabel(vehicle) : null]
                  .filter(Boolean)
                  .join(" · ") || copy.customerSelected}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{messages.pos.customerEmpty}</p>
          )}
        </div>
        <Button
          ref={customerTriggerRef}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setCustomerOpen(true)}
        >
          {customer ? messages.pos.customerEdit : messages.pos.customerSelect}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <section aria-labelledby="transaction-lines-heading" className="px-4 py-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 id="transaction-lines-heading" className="text-sm font-semibold">
                {copy.itemsTitle}
              </h2>
              <p className="text-xs text-muted-foreground">{copy.itemsDescription}</p>
            </div>
            <p className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {copy.cartLineCount.replace("{count}", String(lines.length))}
              <span className="block font-medium text-foreground">
                {cartTotal ?? messages.common.notAvailable}
              </span>
            </p>
          </div>

          {lines.length === 0 ? (
            <EmptyState
              illustration="empty-cart"
              title={copy.cartEmptyTitle}
              description={copy.cartEmptyDescription}
              className="mt-3 gap-0 px-3 py-6"
              action={
                <Button type="button" variant="outline" size="sm" onClick={onAddManualLabour}>
                  {copy.addLabour}
                </Button>
              }
            />
          ) : null}

          <ol className="mt-3 space-y-2" data-order-lines>
            {lines.map((line, index) => {
              const part = parts.find((item) => item.part.id === line.partId);
              const name =
                line.lineType === "part"
                  ? (part?.part.name ?? line.description)
                  : line.description.trim() || copy.descriptionPlaceholder;
              const unitPrice = part
                ? formatMoney(part.part.sellingPrice)
                : line.unitPrice
                  ? formatMoney(line.unitPrice)
                  : messages.common.notAvailable;

              return (
                <li
                  key={line.key}
                  className="rounded-lg border bg-background p-3 shadow-xs"
                  data-order-line
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 text-sm leading-snug font-medium">{name}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={line.lineType === "labour" ? "secondary" : "outline"}>
                          {line.lineType === "labour" ? copy.lineTypeLabour : copy.lineTypePart}
                        </Badge>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {unitPrice}
                        </span>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {lineTotals[index] ?? messages.common.notAvailable}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Kurangi kuantitas baris ${index + 1}`}
                        disabled={Number(line.quantity || "1") <= 1}
                        onClick={() => stepQuantity(index, -1)}
                      >
                        <Minus className="size-3.5" aria-hidden />
                      </Button>
                      <Label htmlFor={`order-line-${line.key}-quantity`} className="sr-only">
                        {copy.quantity}
                      </Label>
                      <Input
                        id={`order-line-${line.key}-quantity`}
                        aria-label={`Kuantitas baris ${index + 1}`}
                        inputMode="decimal"
                        value={line.quantity}
                        placeholder="1"
                        onChange={(event) => onChange(index, { quantity: event.target.value })}
                        className="h-8 w-14 text-center tabular-nums"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Tambah kuantitas baris ${index + 1}`}
                        onClick={() => stepQuantity(index, 1)}
                      >
                        <Plus className="size-3.5" aria-hidden />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`${messages.pos.lineDetails} baris ${index + 1}`}
                        onClick={(event) => {
                          lineTriggerRef.current = event.currentTarget;
                          setEditingKey(line.key);
                        }}
                      >
                        {messages.pos.lineDetails}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive-text"
                        aria-label={`${copy.removeLine} ${index + 1}`}
                        onClick={() => onRemove(index)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="space-y-3 border-t px-4 py-3">
          <details className="group rounded-lg border bg-background">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
              <span>{messages.pos.transactionDetails}</span>
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-3 border-t p-3">
              <p className="text-xs text-muted-foreground">{messages.pos.transactionDetailsHint}</p>

              {canOverride ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="transaction-discount">{copy.transactionDiscount}</Label>
                    <Input
                      id="transaction-discount"
                      inputMode="decimal"
                      value={transactionDiscount}
                      placeholder="0"
                      onChange={(event) => onTransactionDiscountChange(event.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">{copy.transactionDiscountHint}</p>
                  </div>
                  {Number(transactionDiscount || "0") > 0 ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="transaction-discount-reason">
                        {copy.transactionDiscountReason}
                        <span className="ml-1 text-destructive-text" aria-hidden>
                          *
                        </span>
                      </Label>
                      <Select
                        value={discountReasonCode}
                        onValueChange={onDiscountReasonCodeChange}
                        required
                      >
                        <SelectTrigger
                          id="transaction-discount-reason"
                          aria-required
                          className="h-10 w-full"
                        >
                          <SelectValue placeholder={copy.reasonCodePlaceholder} />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(reasonCodes).map(([code, label]) => (
                            <SelectItem key={code} value={code}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="transaction-odometer">{copy.odometer}</Label>
                  <Input
                    id="transaction-odometer"
                    inputMode="numeric"
                    value={odometer}
                    placeholder="85000"
                    onChange={(event) => onOdometerChange(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">{copy.odometerHint}</p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="transaction-notes">{copy.notes}</Label>
                  <Textarea
                    id="transaction-notes"
                    value={notes}
                    maxLength={1000}
                    className="min-h-20"
                    onChange={(event) => onNotesChange(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">{copy.notesHint}</p>
                </div>
              </div>
            </div>
          </details>

          {!canOverride ? (
            <p className="text-sm text-muted-foreground">{copy.noOverrideHint}</p>
          ) : null}

          {shortages.length > 0 ? (
            <>
              <StatusAlert tone="warning" title={copy.stockOverrideTitle}>
                <ul className="space-y-1">
                  {shortages.map(({ part, requested, available }) => (
                    <li key={part.part.id}>
                      {copy.stockShort
                        .replace("{available}", `${available}`)
                        .replace("{requested}", `${requested}`)}
                    </li>
                  ))}
                </ul>
              </StatusAlert>
              {canOverride ? (
                <div className="space-y-1.5">
                  <Label htmlFor="transaction-stock-override">{copy.stockOverrideReason}</Label>
                  <Textarea
                    id="transaction-stock-override"
                    value={stockOverrideReason}
                    minLength={10}
                    maxLength={500}
                    className="min-h-20"
                    onChange={(event) => onStockOverrideReasonChange(event.target.value)}
                    aria-describedby="transaction-stock-override-hint"
                  />
                  <p id="transaction-stock-override-hint" className="text-xs text-muted-foreground">
                    {copy.stockOverrideHint}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}

          {missingReason ? <StatusAlert tone="error">{copy.missingReason}</StatusAlert> : null}
          {discountReasonMissing ? (
            <StatusAlert tone="error">{messages.errors.fields.discountReasonCode}</StatusAlert>
          ) : null}
          {stockOverrideMissing ? (
            <StatusAlert tone="error">{copy.stockOverrideRequired}</StatusAlert>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 space-y-3 border-t bg-background p-4">
        <TotalsPanel
          values={
            previewable && totals
              ? {
                  subtotal: totals.subtotal,
                  discountAmount: totals.discountAmount,
                  taxAmount: totals.taxAmount,
                  total: totals.total,
                  taxRate: totals.taxRate,
                  taxInclusive: totals.taxInclusive,
                }
              : null
          }
          pending={previewable && previewPending}
        />

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {copy.finalWarning}
        </p>

        {state.status === "error" ? (
          <div className="space-y-2">
            <FormFeedback state={state} />
            {fieldErrors.length > 0 ? (
              <ul className="list-inside list-disc space-y-1 text-xs text-destructive-text">
                {fieldErrors.slice(0, 6).map((error, index) => (
                  <li key={`${index}-${error}`}>{error}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <FormFeedback state={state} />
        )}

        <Button
          type="submit"
          form="pos-transaction-form"
          className="h-12 w-full text-base"
          disabled={pending || !ready}
          aria-busy={pending}
        >
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {copy.submitting}
            </>
          ) : (
            <>
              <ReceiptText className="size-4" aria-hidden />
              {messages.pos.pay}
            </>
          )}
        </Button>
      </div>

      <Dialog open={customerOpen} onOpenChange={setCustomerOpen}>
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
          onCloseAutoFocus={(event) => {
            if (!customerTriggerRef.current) return;
            event.preventDefault();
            customerTriggerRef.current.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{copy.customerSectionTitle}</DialogTitle>
            <DialogDescription>{copy.customerSectionDescription}</DialogDescription>
          </DialogHeader>
          <CustomerVehiclePicker
            showHeading={false}
            initialCustomers={initialCustomers}
            selectedCustomer={customer}
            selectedVehicleId={vehicleId}
            onCustomerChange={onCustomerChange}
            onVehicleChange={(next) => {
              onVehicleChange(next);
              if (next) setCustomerOpen(false);
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCustomerOpen(false)}>
              {messages.common.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LineDetailDialog
        line={editingLine}
        index={editingIndex}
        parts={parts}
        mechanics={mechanics}
        canOverride={canOverride}
        lineTotal={editingIndex >= 0 ? (lineTotals[editingIndex] ?? "—") : "—"}
        onChange={onChange}
        open={editingLine !== null}
        onOpenChange={(open) => {
          if (!open) setEditingKey(null);
        }}
        onCloseAutoFocus={(event) => {
          if (!lineTriggerRef.current) return;
          event.preventDefault();
          lineTriggerRef.current.focus();
        }}
      />
    </div>
  );
}
