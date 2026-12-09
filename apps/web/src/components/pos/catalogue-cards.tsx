"use client";

import { Package, Plus, Wrench, type LucideIcon } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { formatMoney, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const copy = messages.transactions.create;

function CardArt({ icon: Icon, name }: { icon: LucideIcon; name: string }) {
  return (
    <div
      className="relative flex h-24 items-center justify-center overflow-hidden rounded-t-xl border-b bg-accent/45"
      aria-hidden
    >
      <span className="absolute -right-2 -bottom-4 text-6xl font-black tracking-tighter text-foreground/5 select-none">
        {name.trim().slice(0, 1).toUpperCase()}
      </span>
      <span className="grid size-12 place-items-center rounded-xl bg-background/80 shadow-xs">
        <Icon className="size-6 text-accent-foreground" />
      </span>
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

  return (
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <CardArt icon={Package} name={part.part.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="line-clamp-2 text-sm leading-snug font-semibold">{part.part.name}</p>
          <p className="truncate text-xs text-muted-foreground">{part.part.sku}</p>
        </div>

        <div className="mt-auto space-y-1">
          <p className="text-base font-semibold tabular-nums">
            {formatMoney(part.part.sellingPrice)}
          </p>
          <p
            className={
              inStock
                ? "text-xs text-muted-foreground"
                : "text-xs font-medium text-destructive-text"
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
          className="mt-1 min-h-11 w-full"
          aria-label={`${copy.addToCart} ${part.part.name} ke keranjang`}
          disabled={!inStock && !canOverride}
          onClick={() => onAdd(part)}
        >
          <Plus className="size-4" aria-hidden />
          {copy.addToCart}
        </Button>
      </div>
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
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <CardArt icon={Wrench} name={service.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="min-w-0 space-y-1">
          <p className="line-clamp-2 text-sm leading-snug font-semibold">{service.name}</p>
          <Badge variant="secondary">{copy.catalogueProvenance}</Badge>
        </div>

        <p className="mt-auto text-base font-semibold tabular-nums">
          {formatMoney(service.defaultPrice)}
        </p>

        <Button
          type="button"
          className="mt-1 min-h-11 w-full"
          aria-label={`${copy.addToCart} ${service.name} ke keranjang`}
          onClick={() => onAdd(service)}
        >
          <Plus className="size-4" aria-hidden />
          {copy.addToCart}
        </Button>
      </div>
    </article>
  );
}
