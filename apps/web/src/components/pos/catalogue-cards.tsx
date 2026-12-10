"use client";

import { Package, Plus, Wrench, type LucideIcon } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const copy = messages.transactions.create;

function CategoryTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground"
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

function StockMeter({
  onHand,
  minimum,
  unit,
  low,
}: {
  onHand: string;
  minimum: string;
  unit: string;
  low: boolean;
}) {
  const quantity = Number(onHand);
  const threshold = Number(minimum);
  const available = Number.isFinite(quantity) && quantity > 0;
  const percent = available
    ? Math.min(100, Math.max(4, threshold > 0 ? (quantity / (threshold * 2)) * 100 : 100))
    : 0;

  return (
    <div data-slot="stock-meter" className="mt-1.5 space-y-1">
      <div aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-border/70">
        <div
          className={cn("h-full rounded-full", low ? "bg-destructive" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p
        className={cn(
          "text-xs tabular-nums",
          low ? "font-medium text-destructive-text" : "text-muted-foreground",
        )}
      >
        {available
          ? copy.stockAvailable
              .replace("{quantity}", formatQuantity(onHand))
              .replace("{unit}", unit)
          : copy.stockEmpty}
      </p>
    </div>
  );
}

export function PartCatalogueCard({
  part,
  canOverride,
  onAdd,
}: {
  part: StockRow;
  canOverride: boolean;
  onAdd: (part: StockRow) => void;
}) {
  const inStock = Number(part.quantityOnHand) > 0;
  const low =
    part.lowStock || Number(part.quantityOnHand) <= Number(part.minimumQuantity) || !inStock;

  return (
    <article
      data-slot="pos-catalogue-card"
      className="flex min-w-0 items-center gap-3 rounded-lg border bg-paper p-3 shadow-none transition-colors hover:border-primary/40 sm:h-full sm:flex-col sm:items-stretch sm:gap-2.5 sm:p-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <CategoryTile icon={Package} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="truncate font-mono text-[11px] tracking-tight text-muted-foreground">
              {part.part.sku}
            </span>
            {low ? (
              <Badge
                variant="outline"
                className="h-5 border-destructive/40 px-1.5 text-[10px] text-destructive-text"
              >
                Stok menipis
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug font-medium">{part.part.name}</p>
          <p className="mt-1 text-base font-semibold tracking-tight tabular-nums">
            {formatMoney(part.part.sellingPrice)}
          </p>
          <StockMeter
            onHand={part.quantityOnHand}
            minimum={part.minimumQuantity}
            unit={part.part.unit}
            low={low}
          />
        </div>
      </div>

      <Button
        type="button"
        variant={inStock || canOverride ? "default" : "outline"}
        className="size-11 shrink-0 sm:mt-auto sm:h-11 sm:w-full"
        aria-label={`${copy.addToCart} ${part.part.name} ke keranjang`}
        disabled={!inStock && !canOverride}
        onClick={() => onAdd(part)}
      >
        <Plus className="size-4" aria-hidden />
        <span className="hidden sm:inline">{copy.addToCart}</span>
      </Button>
    </article>
  );
}

export function ServiceCatalogueCard({
  service,
  onAdd,
}: {
  service: ServiceCatalogueItem;
  onAdd: (service: ServiceCatalogueItem) => void;
}) {
  return (
    <article
      data-slot="pos-catalogue-card"
      className="flex min-w-0 items-center gap-3 rounded-lg border bg-paper p-3 shadow-none transition-colors hover:border-primary/40 sm:h-full sm:flex-col sm:items-stretch sm:gap-2.5 sm:p-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <CategoryTile icon={Wrench} />
        <div className="min-w-0 flex-1">
          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
            {copy.lineTypeLabour}
          </Badge>
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug font-medium">{service.name}</p>
          <p className="mt-1 text-base font-semibold tracking-tight tabular-nums">
            {formatMoney(service.defaultPrice)}
          </p>
        </div>
      </div>

      <Button
        type="button"
        className="size-11 shrink-0 sm:mt-auto sm:h-11 sm:w-full"
        aria-label={`${copy.addToCart} ${service.name} ke keranjang`}
        onClick={() => onAdd(service)}
      >
        <Plus className="size-4" aria-hidden />
        <span className="hidden sm:inline">{copy.addToCart}</span>
      </Button>
    </article>
  );
}
