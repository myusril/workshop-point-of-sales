"use client";

import { useState } from "react";
import Link from "next/link";
import { LoaderCircle, PackageCheck, Plus, Search } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { formatNumber } from "@/lib/format";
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
  const itemCount = tab === "parts" ? filteredParts.length : filteredServices.length;

  return (
    <div data-slot="pos-catalogue" className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 border-b pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2 id="catalogue-heading" className="text-xl font-semibold tracking-tight">
              {copy.catalogueTitle}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
              {tab === "parts"
                ? messages.pos.catalogueCountParts.replace("{count}", formatNumber(itemCount))
                : messages.pos.catalogueCountServices.replace("{count}", formatNumber(itemCount))}
            </p>
          </div>

          <div className="relative w-full lg:max-w-md">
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
              className="h-12 rounded-lg border-input bg-background pr-3 pl-10 text-base"
            />
            <p id="pos-catalogue-search-hint" className="sr-only">
              {messages.pos.searchHint}
            </p>
          </div>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as PosCatalogueTab)}
        className="gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList
            aria-label={copy.catalogueTabsLabel}
            className="h-11 w-full rounded-lg border bg-paper p-1 [&_[data-slot=tabs-trigger]]:shadow-none sm:w-fit"
          >
            <TabsTrigger value="parts">{copy.cataloguePartsTab}</TabsTrigger>
            <TabsTrigger value="services">{copy.catalogueServicesTab}</TabsTrigger>
          </TabsList>

          {tab === "parts" ? (
            <Button
              type="button"
              variant={inStockOnly ? "secondary" : "outline"}
              size="sm"
              className="h-10 bg-background"
              aria-pressed={inStockOnly}
              onClick={() => setInStockOnly((value) => !value)}
            >
              <PackageCheck className="size-4" aria-hidden />
              {messages.pos.stockFilter}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10"
              onClick={onAddManualLabour}
            >
              <Plus className="size-4" aria-hidden />
              {copy.addLabour}
            </Button>
          )}
        </div>

        <TabsContent value="parts" className="space-y-3">
          {partSearchError ? (
            <StatusAlert tone="error" className="px-2.5 py-1.5 text-xs">
              {partSearchError}
            </StatusAlert>
          ) : null}

          {partSearchPending && parts.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {copy.partSearchPending}
            </p>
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
              className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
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
              className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {filteredServices.map((service) => (
                <li key={service.id} className="min-w-0">
                  <ServiceCatalogueCard service={service} onAdd={onAddService} />
                </li>
              ))}
            </ul>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
