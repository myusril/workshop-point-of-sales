"use client";

import { useState } from "react";
import Link from "next/link";
import { LoaderCircle, PackageCheck, Plus, Search } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import type { PosCatalogueTab } from "@/components/pos/pos-workspace";
import { StatusAlert } from "@/components/status-alert";
import { EmptyState } from "@/components/empty-state";
import { PartCatalogueCard, ServiceCatalogueCard } from "@/components/pos/catalogue-cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const copy = messages.transactions.create;

export function CataloguePanel({
  tab,
  onTabChange,
  query,
  onQueryChange,
  parts,
  services,
  canOverride,
  canManageServices,
  partSearchPending,
  partSearchNoResults,
  partSearchError,
  onAddPart,
  onAddService,
  onAddManualLabour,
}: {
  tab: PosCatalogueTab;
  onTabChange: (value: PosCatalogueTab) => void;
  query: string;
  onQueryChange: (value: string) => void;
  parts: StockRow[];
  services: ServiceCatalogueItem[];
  canOverride: boolean;
  canManageServices: boolean;
  partSearchPending: boolean;
  partSearchNoResults: boolean;
  partSearchError: string | null;
  onAddPart: (part: StockRow) => void;
  onAddService: (service: ServiceCatalogueItem) => void;
  onAddManualLabour: () => void;
}) {
  const [inStockOnly, setInStockOnly] = useState(false);

  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  const filteredServices =
    normalizedQuery === ""
      ? services
      : services.filter((service) =>
          service.name.toLocaleLowerCase("id-ID").includes(normalizedQuery),
        );
  const filteredParts = inStockOnly
    ? parts.filter((part) => Number(part.quantityOnHand) > 0)
    : parts;
  const partsSearchActive = query.trim() !== "";
  const stockFilterEmpty = inStockOnly && parts.length > 0 && filteredParts.length === 0;
  const partsNoResults = partSearchNoResults || stockFilterEmpty;

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h2 id="catalogue-heading" className="text-lg font-semibold tracking-tight">
          {copy.catalogueTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.catalogueDescription}</p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as PosCatalogueTab)}
        className="gap-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label={copy.catalogueTabsLabel} className="w-full sm:w-fit">
            <TabsTrigger value="parts">{copy.cataloguePartsTab}</TabsTrigger>
            <TabsTrigger value="services">{copy.catalogueServicesTab}</TabsTrigger>
          </TabsList>
          <div className="relative w-full sm:max-w-xs">
            <Label htmlFor="pos-catalogue-search" className="sr-only">
              {messages.pos.searchLabel}
            </Label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="pos-catalogue-search"
              type="search"
              value={query}
              maxLength={120}
              placeholder={messages.pos.searchPlaceholder}
              onChange={(event) => onQueryChange(event.target.value)}
              aria-describedby="pos-catalogue-search-hint"
              className="h-10 bg-background pl-9"
            />
            <p id="pos-catalogue-search-hint" className="sr-only">
              {messages.pos.searchHint}
            </p>
          </div>
        </div>

        <TabsContent value="parts" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex min-h-8 items-center gap-1.5 text-xs text-muted-foreground">
              {partSearchPending ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                  {copy.partSearchPending}
                </>
              ) : (
                copy.partSearchHint
              )}
            </p>
            <Button
              type="button"
              variant={inStockOnly ? "secondary" : "outline"}
              size="sm"
              aria-pressed={inStockOnly}
              onClick={() => setInStockOnly((value) => !value)}
            >
              <PackageCheck className="size-4" aria-hidden />
              {messages.pos.stockFilter}
            </Button>
          </div>

          {partSearchError ? (
            <StatusAlert tone="error" className="px-2.5 py-1.5 text-xs">
              {partSearchError}
            </StatusAlert>
          ) : null}

          {partSearchPending && parts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{messages.common.loading}</p>
          ) : null}

          {!partSearchPending && partsNoResults ? (
            <EmptyState
              illustration="no-results"
              title={
                stockFilterEmpty && !partSearchNoResults
                  ? messages.pos.stockFilterEmpty
                  : copy.partSearchEmpty
              }
              description={
                stockFilterEmpty && !partSearchNoResults ? messages.pos.stockFilterHint : undefined
              }
              className="py-10"
            />
          ) : null}

          {!partSearchPending &&
          parts.length === 0 &&
          !partsSearchActive &&
          !partSearchNoResults ? (
            <EmptyState
              illustration="empty-no-data"
              title={copy.noPartsTitle}
              description={copy.noPartsDescription}
              className="py-10"
              action={
                canOverride ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/inventory">{messages.nav.inventory}</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : null}

          {filteredParts.length > 0 ? (
            <ul
              data-catalogue="parts"
              aria-label={messages.pos.catalogueCardsLabel}
              className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
            >
              {filteredParts.map((part) => (
                <li key={part.part.id} className="min-w-0">
                  <PartCatalogueCard part={part} canOverride={canOverride} onAdd={onAddPart} />
                </li>
              ))}
            </ul>
          ) : null}
        </TabsContent>

        <TabsContent value="services" className="space-y-3">
          {services.length === 0 ? (
            <EmptyState
              illustration="empty-no-data"
              title={copy.noServicesTitle}
              description={
                canManageServices
                  ? messages.settings.services.emptyDescription
                  : copy.catalogueEmptyServicesDescription
              }
              className="py-10"
              action={
                canManageServices ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/settings/services">{copy.catalogueManageServices}</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : null}

          {services.length > 0 && filteredServices.length === 0 ? (
            <EmptyState illustration="no-results" title={copy.partSearchEmpty} className="py-10" />
          ) : null}

          {filteredServices.length > 0 ? (
            <ul
              data-catalogue="services"
              aria-label={messages.pos.catalogueCardsLabel}
              className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
            >
              {filteredServices.map((service) => (
                <li key={service.id} className="min-w-0">
                  <ServiceCatalogueCard service={service} onAdd={onAddService} />
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
            <Button type="button" variant="ghost" size="sm" onClick={onAddManualLabour}>
              <Plus className="size-4" aria-hidden />
              {copy.addLabour}
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
