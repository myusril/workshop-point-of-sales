"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Plus } from "lucide-react";
import type { ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";
import { EmptyState } from "@/components/empty-state";
import { PartCatalogueCard, ServiceCatalogueCard } from "@/components/pos/catalogue-cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const copy = messages.transactions.create;

export function CataloguePanel({
  parts,
  services,
  canOverride,
  canManageServices,
  partSearchPending,
  partSearchNoResults,
  partSearchError,
  onSearchParts,
  onAddPart,
  onAddService,
  onAddManualLabour,
}: {
  parts: StockRow[];
  services: ServiceCatalogueItem[];
  canOverride: boolean;
  canManageServices: boolean;
  partSearchPending: boolean;
  partSearchNoResults: boolean;
  partSearchError: string | null;
  onSearchParts: (query: string) => void;
  onAddPart: (part: StockRow) => void;
  onAddService: (service: ServiceCatalogueItem) => void;
  onAddManualLabour: () => void;
}) {
  const [partQuery, setPartQuery] = useState("");
  const [serviceQuery, setServiceQuery] = useState("");
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      window.clearTimeout(searchTimer.current ?? undefined);
    };
  }, []);

  function schedulePartSearch(value: string) {
    setPartQuery(value);
    window.clearTimeout(searchTimer.current ?? undefined);
    searchTimer.current = window.setTimeout(() => {
      searchTimer.current = null;
      onSearchParts(value);
    }, 350);
  }

  function runPartSearchNow() {
    window.clearTimeout(searchTimer.current ?? undefined);
    searchTimer.current = null;
    onSearchParts(partQuery);
  }

  const normalizedServiceQuery = serviceQuery.trim().toLocaleLowerCase("id-ID");
  const filteredServices =
    normalizedServiceQuery === ""
      ? services
      : services.filter((service) =>
          service.name.toLocaleLowerCase("id-ID").includes(normalizedServiceQuery),
        );
  const partsSearchActive = partQuery.trim() !== "";

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h2 id="catalogue-heading" className="text-base font-semibold tracking-tight">
          {copy.catalogueTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.catalogueDescription}</p>
      </div>

      <Tabs defaultValue="parts" className="gap-4">
        <TabsList aria-label={copy.catalogueTabsLabel} className="w-full sm:w-fit">
          <TabsTrigger value="parts">{copy.cataloguePartsTab}</TabsTrigger>
          <TabsTrigger value="services">{copy.catalogueServicesTab}</TabsTrigger>
        </TabsList>

        <TabsContent value="parts" className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="transaction-part-search">{copy.catalogueSearchLabel}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="transaction-part-search"
                type="search"
                value={partQuery}
                maxLength={120}
                placeholder={copy.partSearchPlaceholder}
                onChange={(event) => schedulePartSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  runPartSearchNow();
                }}
                aria-describedby="transaction-part-search-hint"
              />
              {partSearchPending ? (
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                  {copy.partSearchPending}
                </span>
              ) : null}
            </div>
            <p id="transaction-part-search-hint" className="text-xs text-muted-foreground">
              {copy.partSearchHint}
            </p>
            {partSearchError ? (
              <StatusAlert tone="error" className="px-2.5 py-1.5 text-xs">
                {partSearchError}
              </StatusAlert>
            ) : null}
          </div>

          {partSearchPending && parts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{messages.common.loading}</p>
          ) : null}

          {!partSearchPending && partSearchNoResults ? (
            <EmptyState illustration="no-results" title={copy.partSearchEmpty} className="py-10" />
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

          {parts.length > 0 ? (
            <ul
              data-catalogue="parts"
              aria-label={messages.pos.catalogueCardsLabel}
              className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
            >
              {parts.map((part) => (
                <li key={part.part.id} className="min-w-0">
                  <PartCatalogueCard part={part} canOverride={canOverride} onAdd={onAddPart} />
                </li>
              ))}
            </ul>
          ) : null}
        </TabsContent>

        <TabsContent value="services" className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="transaction-service-search">{copy.catalogueSearchLabel}</Label>
            <Input
              id="transaction-service-search"
              type="search"
              value={serviceQuery}
              maxLength={120}
              placeholder={copy.catalogueServiceSearchPlaceholder}
              onChange={(event) => setServiceQuery(event.target.value)}
            />
          </div>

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
