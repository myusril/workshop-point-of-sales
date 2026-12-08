"use client";

import { Trash2 } from "lucide-react";
import type { Mechanic, OverrideReasonCode, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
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
  origin: "manual" | "service" | "part";
  serviceId?: string;
  description: string;
  partId: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  mechanicId: string;
  overrideReasonCode: "" | OverrideReasonCode;
};

const copy = messages.transactions.create;
const reasonCodes = copy.reasonCodes;

function stockLabel(part: StockRow): string {
  return `${part.part.sku} · ${part.part.name}`;
}

export function LineEditor({
  lines,
  lineTotals,
  cartTotal,
  parts,
  mechanics,
  canOverride,
  onChange,
  onRemove,
  onAddManualLabour,
}: {
  lines: LineDraft[];
  lineTotals: string[];
  cartTotal: string | null;
  parts: StockRow[];
  mechanics: Mechanic[];
  canOverride: boolean;
  onChange: (index: number, patch: Partial<LineDraft>) => void;
  onRemove: (index: number) => void;
  onAddManualLabour: () => void;
}) {
  return (
    <section aria-labelledby="transaction-lines-heading" className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="transaction-lines-heading" className="text-base font-semibold tracking-tight">
            {copy.itemsTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{copy.itemsDescription}</p>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {copy.cartLineCount.replace("{count}", String(lines.length))} · {copy.cartTotalLabel}{" "}
          {cartTotal ?? "—"}
        </p>
      </div>

      {lines.length === 0 ? (
        <EmptyState
          illustration="empty-cart"
          title={copy.cartEmptyTitle}
          description={copy.cartEmptyDescription}
          className="py-10"
          action={
            <Button type="button" variant="outline" size="sm" onClick={onAddManualLabour}>
              {copy.addLabour}
            </Button>
          }
        />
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
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {copy.lineLabel.replace("{number}", String(index + 1))}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant={line.lineType === "labour" ? "secondary" : "outline"}>
                        {line.lineType === "labour" ? copy.lineTypeLabour : copy.lineTypePart}
                      </Badge>
                      {line.origin === "service" ? (
                        <Badge variant="outline">{copy.catalogueProvenance}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-destructive-text"
                    onClick={() => onRemove(index)}
                    aria-label={`${copy.removeLine} ${index + 1}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    {copy.removeLine}
                  </Button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  {line.lineType === "labour" ? (
                    <>
                      <div className="space-y-1.5 lg:col-span-6">
                        <Label htmlFor={`${lineId}-description`}>
                          {copy.description}
                          <span className="ml-1 text-destructive-text" aria-hidden>
                            *
                          </span>
                        </Label>
                        <Input
                          id={`${lineId}-description`}
                          value={line.description}
                          maxLength={200}
                          placeholder={copy.descriptionPlaceholder}
                          onChange={(event) => onChange(index, { description: event.target.value })}
                          required
                          aria-required
                        />
                      </div>
                      <div className="space-y-1.5 lg:col-span-6">
                        <Label htmlFor={`${lineId}-mechanic`}>{copy.mechanic}</Label>
                        <Select
                          value={line.mechanicId}
                          onValueChange={(value) => onChange(index, { mechanicId: value })}
                        >
                          <SelectTrigger id={`${lineId}-mechanic`} className="h-10 w-full">
                            <SelectValue placeholder={copy.mechanicPlaceholder} />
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
                      <p className="text-sm font-medium">{copy.part}</p>
                      <p className="min-w-0 break-words text-sm">
                        {part ? stockLabel(part) : line.description}
                      </p>
                      {part ? (
                        <p
                          className={cn(
                            "text-xs tabular-nums",
                            short ? "font-medium text-destructive-text" : "text-muted-foreground",
                          )}
                        >
                          {short
                            ? copy.stockShort
                                .replace("{available}", formatQuantity(part.quantityOnHand))
                                .replace("{requested}", formatQuantity(line.quantity || "0"))
                            : copy.stockAvailable
                                .replace("{quantity}", formatQuantity(part.quantityOnHand))
                                .replace("{unit}", part.part.unit)}
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div className="space-y-1.5 lg:col-span-3">
                    <Label htmlFor={`${lineId}-quantity`}>
                      {copy.quantity}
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
                      {copy.unitPrice}
                      <span className="ml-1 text-destructive-text" aria-hidden>
                        *
                      </span>
                    </Label>
                    {line.lineType === "part" && !canOverride ? (
                      <Input
                        id={`${lineId}-price`}
                        readOnly
                        value={part ? formatMoney(part.part.sellingPrice) : "—"}
                        className="bg-muted/40 tabular-nums"
                      />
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
                        {copy.unitPriceHint.replace("{price}", formatMoney(part.part.sellingPrice))}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5 lg:col-span-3">
                    <Label htmlFor={`${lineId}-discount`}>{copy.discount}</Label>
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
                      <Input
                        id={`${lineId}-discount`}
                        readOnly
                        value={formatMoney("0.00")}
                        className="bg-muted/40 tabular-nums"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5 lg:col-span-2">
                    <p className="text-sm font-medium">{copy.lineTotal}</p>
                    <p className="flex h-9 items-center justify-end rounded-md bg-muted/40 px-3 text-sm font-semibold tabular-nums">
                      {lineTotals[index] ?? "—"}
                    </p>
                  </div>

                  {needsReason ? (
                    <div className="space-y-1.5 lg:col-span-12">
                      <Label htmlFor={`${lineId}-reason`}>
                        {copy.reasonCode}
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
              </Card>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
