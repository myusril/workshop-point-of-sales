"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ReceiptText, ShieldAlert } from "lucide-react";
import type { Mechanic, StockRow } from "@workshop/contracts";
import {
  createTransactionAction,
  previewTransactionTotalsAction,
  searchTransactionPartsAction,
  type CustomerOption,
  type PreviewTotals,
  type VehicleOption,
} from "@/app/(backoffice)/transactions/actions";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { formatMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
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
import { CustomerVehiclePicker } from "./customer-vehicle-picker";
import { LineEditor, type LineDraft } from "./line-editor";
import { TotalsPanel } from "./totals-panel";
import { Card } from "@/components/ui/card";

type CreateState = ActionState<{ id: string }>;

type PreviewItem =
  | {
      lineType: "labour";
      description: string;
      quantity: string;
      unitPrice: string;
      discountAmount: string;
      mechanicId?: string;
      overrideReasonCode?: string;
    }
  | {
      lineType: "part";
      partId: string;
      quantity: string;
      unitPrice?: string;
      discountAmount: string;
      overrideReasonCode?: string;
    };

const reasonCodes = messages.transactions.create.reasonCodes;

function makeLine(key: string, lineType: LineDraft["lineType"]): LineDraft {
  return {
    key,
    lineType,
    description: "",
    partId: "",
    quantity: "1",
    unitPrice: "",
    discountAmount: "0.00",
    mechanicId: "",
    overrideReasonCode: "",
  };
}

function positive(value: string): boolean {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0;
}

function moneyValid(value: string): boolean {
  return /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(value);
}

export function TransactionForm({
  initialCustomers,
  initialParts,
  mechanics,
  canOverride,
  idempotencyKey,
}: {
  initialCustomers: CustomerOption[];
  initialParts: StockRow[];
  mechanics: Mechanic[];
  canOverride: boolean;
  idempotencyKey: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<CreateState, FormData>(
    createTransactionAction,
    IDLE_ACTION_STATE,
  );
  const nextKey = useRef(2);
  const initialPartsRef = useRef(initialParts);
  const partSearchRequest = useRef(0);
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [vehicleId, setVehicleId] = useState("");
  const [parts, setParts] = useState<StockRow[]>(initialParts);
  const [partSearchPending, setPartSearchPending] = useState(false);
  const [partSearchNoResults, setPartSearchNoResults] = useState(false);
  const [partSearchError, setPartSearchError] = useState<string | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([makeLine("line-1", "labour")]);
  const linesRef = useRef(lines);

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);
  const [transactionDiscount, setTransactionDiscount] = useState("");
  const [discountReasonCode, setDiscountReasonCode] = useState("");
  const [stockOverrideReason, setStockOverrideReason] = useState("");
  const [totals, setTotals] = useState<PreviewTotals | null>(null);
  const [previewPending, setPreviewPending] = useState(false);

  useEffect(() => {
    if (state.status !== "success" || !state.data?.id) return;
    router.replace(`/transactions/${state.data.id}?notice=created`);
  }, [state, router]);

  const partsById = new Map(parts.map((part) => [part.part.id, part]));

  function buildItem(line: LineDraft, preview: boolean): PreviewItem {
    const part = partsById.get(line.partId);
    if (line.lineType === "part") {
      const price = canOverride
        ? moneyInputValue(line.unitPrice)
        : moneyInputValue(part?.part.sellingPrice ?? "");
      return {
        lineType: "part",
        partId: line.partId,
        quantity: line.quantity,
        ...(preview || canOverride ? { unitPrice: price } : {}),
        discountAmount: line.discountAmount || "0.00",
        ...(line.overrideReasonCode ? { overrideReasonCode: line.overrideReasonCode } : {}),
      };
    }
    return {
      lineType: "labour",
      description: line.description.trim(),
      quantity: line.quantity,
      unitPrice: moneyInputValue(line.unitPrice),
      discountAmount: line.discountAmount || "0.00",
      ...(line.mechanicId ? { mechanicId: line.mechanicId } : {}),
      ...(line.overrideReasonCode ? { overrideReasonCode: line.overrideReasonCode } : {}),
    };
  }

  function previewReady(line: LineDraft): boolean {
    if (!positive(line.quantity)) return false;
    if (line.lineType === "labour") {
      return line.description.trim().length > 0 && moneyValid(moneyInputValue(line.unitPrice));
    }
    const part = partsById.get(line.partId);
    if (!part) return false;
    const price = canOverride
      ? moneyValid(moneyInputValue(line.unitPrice))
      : part.part.sellingPrice !== "";
    return price;
  }

  function lineNeedsReason(line: LineDraft): boolean {
    if (!canOverride) return false;
    const discount = Number(line.discountAmount || "0");
    if (discount > 0) return true;
    if (line.lineType !== "part") return false;
    const part = partsById.get(line.partId);
    if (!part) return false;
    return Number(moneyInputValue(line.unitPrice)) !== Number(part.part.sellingPrice);
  }

  const missingReason = lines.some((line) => lineNeedsReason(line) && !line.overrideReasonCode);

  const shortages = Array.from(
    lines.reduce((accumulator, line) => {
      if (line.lineType !== "part" || !line.partId) return accumulator;
      accumulator.set(
        line.partId,
        (accumulator.get(line.partId) ?? 0) + Number(line.quantity || "0"),
      );
      return accumulator;
    }, new Map<string, number>()),
  )
    .map(([partId, requested]) => {
      const part = partsById.get(partId);
      if (!part) return null;
      return { part, requested, available: Number(part.quantityOnHand) };
    })
    .filter(
      (item): item is { part: StockRow; requested: number; available: number } =>
        item !== null && item.requested > item.available,
    );

  const stockOverrideMissing =
    shortages.length > 0 && canOverride && stockOverrideReason.trim().length < 10;
  const discountReasonMissing =
    canOverride && Number(transactionDiscount || "0") > 0 && discountReasonCode === "";

  const itemsPreview = lines.map((line) => buildItem(line, true));
  const previewable = lines.length > 0 && lines.every(previewReady);
  const itemsJson = JSON.stringify(lines.map((line) => buildItem(line, false)));
  const transactionDiscountValue = moneyInputValue(transactionDiscount) || "0.00";

  useEffect(() => {
    if (!previewable) return;
    let active = true;
    const timer = setTimeout(() => {
      setPreviewPending(true);
      void previewTransactionTotalsAction({
        items: itemsPreview,
        discountAmount: transactionDiscountValue,
      })
        .then((result) => {
          if (active) setTotals(result);
        })
        .finally(() => {
          if (active) setPreviewPending(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // The serialised line data is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(itemsPreview), transactionDiscountValue, previewable]);

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((current) =>
      current.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        let next = { ...line, ...patch };
        if (patch.partId !== undefined) {
          const part = partsById.get(patch.partId);
          next = {
            ...next,
            description: part?.part.name ?? "",
            unitPrice: part?.part.sellingPrice ?? "",
            discountAmount: "0.00",
            overrideReasonCode: "",
          };
        }
        return next;
      }),
    );
  }

  function addLine(type: LineDraft["lineType"]) {
    const key = `line-${nextKey.current}`;
    nextKey.current += 1;
    setLines((current) => [...current, makeLine(key, type)]);
  }

  function removeLine(index: number) {
    setLines((current) => (current.length <= 1 ? current : current.filter((_, i) => i !== index)));
  }

  async function searchParts(query: string) {
    const q = query.trim();
    const requestId = partSearchRequest.current + 1;
    partSearchRequest.current = requestId;
    if (q === "") {
      const selectedIds = new Set(linesRef.current.map((line) => line.partId).filter(Boolean));
      setParts((current) => {
        const seen = new Set<string>();
        const merged: StockRow[] = [];
        const selected = current.filter((part) => selectedIds.has(part.part.id));
        for (const part of [...initialPartsRef.current, ...selected]) {
          if (seen.has(part.part.id)) continue;
          seen.add(part.part.id);
          merged.push(part);
        }
        return merged;
      });
      setPartSearchPending(false);
      setPartSearchNoResults(false);
      setPartSearchError(null);
      return;
    }

    setPartSearchPending(true);
    const result = await searchTransactionPartsAction(q);
    if (partSearchRequest.current !== requestId) return;
    setPartSearchPending(false);
    if (result.status === "success") {
      const resultParts = result.data ?? [];
      const selectedIds = new Set(linesRef.current.map((line) => line.partId).filter(Boolean));
      setParts((current) => {
        const selected = current.filter((part) => selectedIds.has(part.part.id));
        const seen = new Set<string>();
        const merged: StockRow[] = [];
        for (const part of [...resultParts, ...selected]) {
          if (seen.has(part.part.id)) continue;
          seen.add(part.part.id);
          merged.push(part);
        }
        return merged;
      });
      setPartSearchNoResults(resultParts.length === 0);
      setPartSearchError(null);
    } else if (result.status === "error") {
      setPartSearchNoResults(false);
      setPartSearchError(result.message);
    }
  }

  const fieldErrors =
    state.status === "error" && state.fieldErrors ? Object.values(state.fieldErrors) : [];
  const ready =
    idempotencyKey !== "" &&
    customer !== null &&
    vehicleId !== "" &&
    lines.length > 0 &&
    !missingReason &&
    !stockOverrideMissing &&
    !discountReasonMissing;

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="discountAmount" value={transactionDiscountValue} />
      {discountReasonCode ? (
        <input type="hidden" name="discountReasonCode" value={discountReasonCode} />
      ) : null}
      {shortages.length > 0 && stockOverrideReason.trim() ? (
        <input type="hidden" name="stockOverrideReason" value={stockOverrideReason.trim()} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-4 sm:p-5 gap-0">
            <CustomerVehiclePicker
              initialCustomers={initialCustomers}
              selectedCustomer={customer}
              selectedVehicleId={vehicleId}
              onCustomerChange={(next) => {
                setCustomer(next);
                setVehicleId("");
                if (!next) setLines((current) => current);
              }}
              onVehicleChange={(vehicle: VehicleOption | null) => setVehicleId(vehicle?.id ?? "")}
            />
          </Card>

          <Card className="p-4 sm:p-5 gap-0">
            <LineEditor
              lines={lines}
              lineTotals={
                previewable && totals
                  ? totals.lines.map((line) => formatMoney(line.total))
                  : lines.map(() => "—")
              }
              parts={parts}
              mechanics={mechanics}
              canOverride={canOverride}
              catalogueEmpty={initialParts.length === 0}
              partSearchPending={partSearchPending}
              partSearchNoResults={partSearchNoResults}
              partSearchError={partSearchError}
              onSearchParts={searchParts}
              onChange={updateLine}
              onRemove={removeLine}
              onAddLabour={() => addLine("labour")}
              onAddPart={() => addLine("part")}
            />
          </Card>

          <Card className="space-y-4 p-4 sm:p-5 gap-0">
            <h2 className="text-base font-semibold tracking-tight">
              {messages.transactions.create.totalsTitle}
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {canOverride ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="transaction-discount">
                      {messages.transactions.create.transactionDiscount}
                    </Label>
                    <Input
                      id="transaction-discount"
                      inputMode="decimal"
                      value={transactionDiscount}
                      placeholder="0"
                      onChange={(event) => setTransactionDiscount(event.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {messages.transactions.create.transactionDiscountHint}
                    </p>
                  </div>
                  {Number(transactionDiscount || "0") > 0 ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="transaction-discount-reason">
                        {messages.transactions.create.transactionDiscountReason}
                        <span className="ml-1 text-destructive-text" aria-hidden>
                          *
                        </span>
                      </Label>
                      <Select
                        value={discountReasonCode}
                        onValueChange={(value) => setDiscountReasonCode(value)}
                        required
                      >
                        <SelectTrigger
                          id="transaction-discount-reason"
                          aria-required
                          className="h-10 w-full"
                        >
                          <SelectValue
                            placeholder={messages.transactions.create.reasonCodePlaceholder}
                          />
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
                </>
              ) : (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  {messages.transactions.create.noOverrideHint}
                </p>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="transaction-odometer">
                  {messages.transactions.create.odometer}
                </Label>
                <Input
                  id="transaction-odometer"
                  name="odometer"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  type="number"
                  placeholder="85000"
                />
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.create.odometerHint}
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="transaction-notes">{messages.transactions.create.notes}</Label>
                <Textarea
                  id="transaction-notes"
                  name="notes"
                  maxLength={1000}
                  className="min-h-20"
                />
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.create.notesHint}
                </p>
              </div>

              {canOverride ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="transaction-stock-override">
                    {messages.transactions.create.stockOverrideReason}
                  </Label>
                  <Textarea
                    id="transaction-stock-override"
                    value={stockOverrideReason}
                    minLength={10}
                    maxLength={500}
                    className="min-h-20"
                    onChange={(event) => setStockOverrideReason(event.target.value)}
                    aria-describedby="transaction-stock-override-hint"
                  />
                  <p id="transaction-stock-override-hint" className="text-xs text-muted-foreground">
                    {messages.transactions.create.stockOverrideHint}
                  </p>
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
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

          {shortages.length > 0 ? (
            <StatusAlert tone="warning" title={messages.transactions.create.stockOverrideTitle}>
              <ul className="space-y-1">
                {shortages.map(({ part, requested, available }) => (
                  <li key={part.part.id}>
                    {messages.transactions.create.stockShort
                      .replace("{available}", `${available}`)
                      .replace("{requested}", `${requested}`)}
                  </li>
                ))}
              </ul>
            </StatusAlert>
          ) : null}

          {missingReason ? (
            <StatusAlert tone="error">{messages.transactions.create.missingReason}</StatusAlert>
          ) : null}
          {discountReasonMissing ? (
            <StatusAlert tone="error">{messages.errors.fields.discountReasonCode}</StatusAlert>
          ) : null}
          {stockOverrideMissing ? (
            <StatusAlert tone="error">
              {messages.transactions.create.stockOverrideRequired}
            </StatusAlert>
          ) : null}

          <Card className="space-y-3 p-4 gap-0">
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {messages.transactions.create.finalWarning}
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
              className="w-full"
              disabled={pending || !ready}
              aria-busy={pending}
            >
              {pending ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  {messages.transactions.create.submitting}
                </>
              ) : (
                <>
                  <ReceiptText className="size-4" aria-hidden />
                  {messages.transactions.create.submit}
                </>
              )}
            </Button>
            <Button asChild variant="outline" className="w-full">
              <a href="/transactions">{messages.common.cancel}</a>
            </Button>
          </Card>
        </aside>
      </div>
    </form>
  );
}
