"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import type { Mechanic, OverrideReasonCode, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type LineDraft = {
  key: string;
  lineType: "labour" | "part";
  description: string;
  partId: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  mechanicId: string;
  overrideReasonCode: "" | OverrideReasonCode;
};

const reasonCodes = messages.transactions.create.reasonCodes;

function stockLabel(part: StockRow): string {
  return `${part.part.sku} · ${part.part.name}`;
}

export function LineEditor({
  lines,
  lineTotals,
  parts,
  mechanics,
  canOverride,
  catalogueEmpty,
  partSearchPending,
  partSearchNoResults,
  partSearchError,
  onSearchParts,
  onChange,
  onRemove,
  onAddLabour,
  onAddPart,
}: {
  lines: LineDraft[];
  lineTotals: string[];
  parts: StockRow[];
  mechanics: Mechanic[];
  canOverride: boolean;
  catalogueEmpty: boolean;
  partSearchPending: boolean;
  partSearchNoResults: boolean;
  partSearchError: string | null;
  onSearchParts: (query: string) => void;
  onChange: (index: number, patch: Partial<LineDraft>) => void;
  onRemove: (index: number) => void;
  onAddLabour: () => void;
  onAddPart: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      window.clearTimeout(searchTimer.current ?? undefined);
    };
  }, []);

  function scheduleSearch(value: string) {
    setSearchQuery(value);
    window.clearTimeout(searchTimer.current ?? undefined);
    searchTimer.current = window.setTimeout(() => {
      searchTimer.current = null;
      onSearchParts(value);
    }, 350);
  }

  function runSearchNow() {
    window.clearTimeout(searchTimer.current ?? undefined);
    searchTimer.current = null;
    onSearchParts(searchQuery);
  }

  return (
    <section aria-labelledby="transaction-lines-heading" className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="transaction-lines-heading" className="text-base font-semibold tracking-tight">
            {messages.transactions.create.itemsTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {messages.transactions.create.itemsDescription}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onAddLabour}>
            <Plus className="size-4" aria-hidden />
            {messages.transactions.create.addLabour}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAddPart}
            disabled={parts.length === 0}
          >
            <Plus className="size-4" aria-hidden />
            {messages.transactions.create.addPart}
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="transaction-part-search">
          {messages.transactions.create.partSearchLabel}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id="transaction-part-search"
            type="search"
            value={searchQuery}
            maxLength={120}
            placeholder={messages.transactions.create.partSearchPlaceholder}
            onChange={(event) => scheduleSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              runSearchNow();
            }}
            aria-describedby="transaction-part-search-hint"
          />
          {partSearchPending ? (
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              {messages.transactions.create.partSearchPending}
            </span>
          ) : null}
        </div>
        <p id="transaction-part-search-hint" className="text-xs text-muted-foreground">
          {messages.transactions.create.partSearchHint}
        </p>
        {partSearchError ? (
          <StatusAlert tone="error" className="px-2.5 py-1.5 text-xs">
            {partSearchError}
          </StatusAlert>
        ) : null}
        {searchQuery.trim() !== "" && !partSearchPending && partSearchNoResults ? (
          <p className="text-xs text-muted-foreground">
            {messages.transactions.create.partSearchEmpty}
          </p>
        ) : null}
      </div>

      {catalogueEmpty && parts.length === 0 ? (
        <StatusAlert tone="info" title={messages.transactions.create.noPartsTitle}>
          {messages.transactions.create.noPartsDescription}
        </StatusAlert>
      ) : null}

      <ol className="space-y-3">
        {lines.map((line, index) => {
          const part = parts.find((item) => item.part.id === line.partId);
          const available = part ? Number(part.quantityOnHand) : 0;
          const requested = Number(line.quantity || "0");
          const short = part !== undefined && requested > available;
          const cataloguePrice = part?.part.sellingPrice ?? "";
          const priceOverridden =
            line.lineType === "part" &&
            cataloguePrice !== "" &&
            line.unitPrice !== "" &&
            Number(line.unitPrice) !== Number(cataloguePrice);
          const discount = Number(line.discountAmount || "0");
          const needsReason = canOverride && (discount > 0 || priceOverridden);
          const lineId = `transaction-line-${line.key}`;

          return (
            <li key={line.key}>
              <Card className="gap-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {messages.transactions.create.lineLabel.replace(
                        "{number}",
                        String(index + 1),
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {line.lineType === "labour"
                        ? messages.transactions.create.lineTypeLabour
                        : messages.transactions.create.lineTypePart}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive-text"
                    onClick={() => onRemove(index)}
                    disabled={lines.length <= 1}
                    aria-label={`${messages.transactions.create.removeLine} ${index + 1}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    {messages.transactions.create.removeLine}
                  </Button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  {line.lineType === "labour" ? (
                    <>
                      <div className="space-y-1.5 lg:col-span-6">
                        <Label htmlFor={`${lineId}-description`}>
                          {messages.transactions.create.description}
                          <span className="ml-1 text-destructive-text" aria-hidden>
                            *
                          </span>
                        </Label>
                        <Input
                          id={`${lineId}-description`}
                          value={line.description}
                          maxLength={200}
                          placeholder={messages.transactions.create.descriptionPlaceholder}
                          onChange={(event) => onChange(index, { description: event.target.value })}
                          required
                          aria-required
                        />
                      </div>
                      <div className="space-y-1.5 lg:col-span-6">
                        <Label htmlFor={`${lineId}-mechanic`}>
                          {messages.transactions.create.mechanic}
                        </Label>
                        <Select
                          value={line.mechanicId}
                          onValueChange={(value) => onChange(index, { mechanicId: value })}
                        >
                          <SelectTrigger id={`${lineId}-mechanic`} className="h-10 w-full">
                            <SelectValue
                              placeholder={messages.transactions.create.mechanicPlaceholder}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {mechanics.map((mechanic) => (
                              <SelectItem key={mechanic.id} value={mechanic.id}>
                                {mechanic.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-1.5 lg:col-span-12">
                      <Label htmlFor={`${lineId}-part`}>
                        {messages.transactions.create.part}
                        <span className="ml-1 text-destructive-text" aria-hidden>
                          *
                        </span>
                      </Label>
                      <Select
                        value={line.partId}
                        onValueChange={(value) => onChange(index, { partId: value })}
                        required
                      >
                        <SelectTrigger id={`${lineId}-part`} aria-required className="h-10 w-full">
                          <SelectValue placeholder={messages.transactions.create.partPlaceholder} />
                        </SelectTrigger>
                        <SelectContent>
                          {parts.map((item) => (
                            <SelectItem key={item.part.id} value={item.part.id}>
                              {stockLabel(item)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {part ? (
                        <p
                          className={cn(
                            "text-xs tabular-nums",
                            short ? "font-medium text-destructive-text" : "text-muted-foreground",
                          )}
                        >
                          {short
                            ? messages.transactions.create.stockShort
                                .replace("{available}", formatQuantity(part.quantityOnHand))
                                .replace("{requested}", formatQuantity(line.quantity || "0"))
                            : messages.transactions.create.stockAvailable
                                .replace("{quantity}", formatQuantity(part.quantityOnHand))
                                .replace("{unit}", part.part.unit)}
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div className="space-y-1.5 lg:col-span-3">
                    <Label htmlFor={`${lineId}-quantity`}>
                      {messages.transactions.create.quantity}
                      <span className="ml-1 text-destructive-text" aria-hidden>
                        *
                      </span>
                    </Label>
                    <Input
                      id={`${lineId}-quantity`}
                      inputMode="decimal"
                      value={line.quantity}
                      placeholder="1"
                      onChange={(event) => onChange(index, { quantity: event.target.value })}
                      required
                      aria-required
                    />
                  </div>

                  <div className="space-y-1.5 lg:col-span-4">
                    <Label htmlFor={`${lineId}-price`}>
                      {messages.transactions.create.unitPrice}
                      <span className="ml-1 text-destructive-text" aria-hidden>
                        *
                      </span>
                    </Label>
                    {line.lineType === "part" && !canOverride ? (
                      <div
                        id={`${lineId}-price`}
                        className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm tabular-nums"
                      >
                        {part ? formatMoney(part.part.sellingPrice) : "—"}
                      </div>
                    ) : (
                      <Input
                        id={`${lineId}-price`}
                        inputMode="decimal"
                        value={moneyInputValue(line.unitPrice)}
                        onChange={(event) => onChange(index, { unitPrice: event.target.value })}
                        required
                        aria-required
                      />
                    )}
                    {line.lineType === "part" && part ? (
                      <p className="text-xs text-muted-foreground">
                        {messages.transactions.create.unitPriceHint.replace(
                          "{price}",
                          formatMoney(part.part.sellingPrice),
                        )}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5 lg:col-span-3">
                    <Label htmlFor={`${lineId}-discount`}>
                      {messages.transactions.create.discount}
                    </Label>
                    {canOverride ? (
                      <Input
                        id={`${lineId}-discount`}
                        inputMode="decimal"
                        value={line.discountAmount}
                        placeholder="0"
                        onChange={(event) =>
                          onChange(index, { discountAmount: event.target.value })
                        }
                      />
                    ) : (
                      <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm tabular-nums">
                        {formatMoney("0.00")}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 lg:col-span-2">
                    <p className="text-sm font-medium">{messages.transactions.create.lineTotal}</p>
                    <p className="flex h-11 items-center justify-end rounded-md bg-muted/40 px-3 text-sm font-semibold tabular-nums">
                      {lineTotals[index] ?? "—"}
                    </p>
                  </div>

                  {needsReason ? (
                    <div className="space-y-1.5 lg:col-span-12">
                      <Label htmlFor={`${lineId}-reason`}>
                        {messages.transactions.create.reasonCode}
                        <span className="ml-1 text-destructive-text" aria-hidden>
                          *
                        </span>
                      </Label>
                      <Select
                        value={line.overrideReasonCode}
                        onValueChange={(value) =>
                          onChange(index, {
                            overrideReasonCode: value as LineDraft["overrideReasonCode"],
                          })
                        }
                        required
                      >
                        <SelectTrigger
                          id={`${lineId}-reason`}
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
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      {lines.length === 0 ? (
        <StatusAlert tone="error">{messages.transactions.create.invalidItems}</StatusAlert>
      ) : null}
    </section>
  );
}
