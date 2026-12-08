"use client";

import { Package, Plus, Wrench, type LucideIcon } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const copy = messages.transactions.create;

function CardTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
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

  return (
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs">
      <div className="flex min-w-0 items-start gap-2.5">
        <CardTile icon={Package} />
        <div className="min-w-0 space-y-0.5">
          <p className="line-clamp-2 text-sm leading-snug font-medium">{part.part.name}</p>
          <p className="truncate text-xs text-muted-foreground">{part.part.sku}</p>
        </div>
      </div>

      <div className="mt-auto space-y-1">
        <p className="text-sm font-semibold tabular-nums">{formatMoney(part.part.sellingPrice)}</p>
        <p
          className={
            inStock ? "text-xs text-muted-foreground" : "text-xs font-medium text-destructive-text"
          }
        >
          {inStock
            ? copy.stockAvailable
                .replace("{quantity}", formatQuantity(part.quantityOnHand))
                .replace("{unit}", part.part.unit)
            : copy.stockEmpty}
        </p>
      </div>

      <Button
        type="button"
        variant={inStock ? "default" : "outline"}
        className="min-h-11 w-full"
        aria-label={`${copy.addToCart} ${part.part.name} ke keranjang`}
        disabled={!inStock && !canOverride}
        onClick={() => onAdd(part)}
      >
        <Plus className="size-4" aria-hidden />
        {copy.addToCart}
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
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs">
      <div className="flex min-w-0 items-start gap-2.5">
        <CardTile icon={Wrench} />
        <div className="min-w-0 space-y-0.5">
          <p className="line-clamp-2 text-sm leading-snug font-medium">{service.name}</p>
          <Badge variant="secondary">{copy.catalogueProvenance}</Badge>
        </div>
      </div>

      <p className="mt-auto text-sm font-semibold tabular-nums">
        {formatMoney(service.defaultPrice)}
      </p>

      <Button
        type="button"
        className="min-h-11 w-full"
        aria-label={`${copy.addToCart} ${service.name} ke keranjang`}
        onClick={() => onAdd(service)}
      >
        <Plus className="size-4" aria-hidden />
        {copy.addToCart}
      </Button>
    </article>
  );
}
