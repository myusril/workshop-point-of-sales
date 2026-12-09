"use client";

import type { Mechanic, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import type { LineDraft } from "@/components/transactions/line-draft";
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

const copy = messages.transactions.create;
const reasonCodes = copy.reasonCodes;

export function LineDetailDialog({
  line,
  index,
  parts,
  mechanics,
  canOverride,
  lineTotal,
  onChange,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  line: LineDraft | null;
  index: number;
  parts: StockRow[];
  mechanics: Mechanic[];
  canOverride: boolean;
  lineTotal: string;
  onChange: (index: number, patch: Partial<LineDraft>) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  if (!line) return null;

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
  const lineId = `line-detail-${line.key}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>
            {messages.pos.lineDetailsTitle.replace("{number}", String(index + 1))}
          </DialogTitle>
          <DialogDescription>{messages.pos.lineDetailsDescription}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          {line.lineType === "labour" ? (
            <div className="space-y-1.5 sm:col-span-2">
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
          ) : (
            <div className="space-y-1 rounded-lg border bg-muted/40 p-3 sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">{copy.part}</p>
              <p className="text-sm font-medium">
                {part ? `${part.part.sku} · ${part.part.name}` : line.description}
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

          {line.lineType === "labour" ? (
            <div className="space-y-1.5 sm:col-span-2">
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
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor={`${lineId}-quantity`}>
              {copy.quantity}
              <span className="ml-1 text-destructive-text" aria-hidden>
                *
              </span>
            </Label>
            <Input
              id={`${lineId}-quantity`}
              aria-label={`Kuantitas baris ${index + 1}`}
              inputMode="decimal"
              value={line.quantity}
              placeholder="1"
              onChange={(event) => onChange(index, { quantity: event.target.value })}
              required
              aria-required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${lineId}-price`}>
              {copy.unitPrice}
              <span className="ml-1 text-destructive-text" aria-hidden>
                *
              </span>
            </Label>
            {line.lineType === "part" && !canOverride ? (
              <Input
                id={`${lineId}-price`}
                aria-label={`Harga satuan baris ${index + 1}`}
                readOnly
                value={part ? formatMoney(part.part.sellingPrice) : "—"}
                className="bg-muted/40 tabular-nums"
              />
            ) : (
              <Input
                id={`${lineId}-price`}
                aria-label={`Harga satuan baris ${index + 1}`}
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

          <div className="space-y-1.5">
            <Label htmlFor={`${lineId}-discount`}>{copy.discount}</Label>
            {canOverride ? (
              <Input
                id={`${lineId}-discount`}
                aria-label={`Diskon baris ${index + 1}`}
                inputMode="decimal"
                value={line.discountAmount}
                placeholder="0"
                onChange={(event) => onChange(index, { discountAmount: event.target.value })}
              />
            ) : (
              <Input
                id={`${lineId}-discount`}
                aria-label={`Diskon baris ${index + 1}`}
                readOnly
                value={formatMoney("0.00")}
                className="bg-muted/40 tabular-nums"
              />
            )}
            <p className="text-xs text-muted-foreground">{copy.discountHint}</p>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium">{copy.lineTotal}</p>
            <p className="flex h-9 items-center justify-end rounded-md bg-muted/40 px-3 text-sm font-semibold tabular-nums">
              {lineTotal}
            </p>
          </div>

          {needsReason ? (
            <div className="space-y-1.5 sm:col-span-2">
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
                <SelectTrigger id={`${lineId}-reason`} aria-required className="h-10 w-full">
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

        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {messages.pos.lineDetailsDone}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
