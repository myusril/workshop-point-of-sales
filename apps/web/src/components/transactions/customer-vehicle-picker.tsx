"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Search, UserRound, X } from "lucide-react";
import {
  loadTransactionVehiclesAction,
  searchTransactionCustomersAction,
  type CustomerOption,
  type VehicleOption,
} from "@/app/(backoffice)/transactions/actions";
import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusAlert } from "@/components/status-alert";

const copy = messages.transactions.create;

export function CustomerVehiclePicker({
  initialCustomers,
  selectedCustomer,
  selectedVehicleId,
  onCustomerChange,
  onVehicleChange,
  showHeading = true,
  variant = "popover",
}: {
  initialCustomers: CustomerOption[];
  selectedCustomer: CustomerOption | null;
  selectedVehicleId: string;
  onCustomerChange: (customer: CustomerOption | null) => void;
  onVehicleChange: (vehicle: VehicleOption | null) => void;
  showHeading?: boolean;
  variant?: "popover" | "inline";
}) {
  const inline = variant === "inline";
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState(initialCustomers);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [searchPending, startSearch] = useTransition();
  const [loadingVehicles, setLoadingVehicles] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [customerResultsOpen, setCustomerResultsOpen] = useState(false);
  const vehicleRequest = useRef(0);
  const loadedCustomerId = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  function loadVehicles(customer: CustomerOption) {
    const requestId = vehicleRequest.current + 1;
    vehicleRequest.current = requestId;
    setVehicles([]);
    setLoadingVehicles(true);
    void loadTransactionVehiclesAction(customer.id)
      .then((result) => {
        if (vehicleRequest.current !== requestId) return;
        setLoadingVehicles(false);
        if (result.status === "success") {
          setVehicles(result.data ?? []);
          setSearchError(null);
        } else if (result.status === "error") {
          setVehicles([]);
          setSearchError(result.message);
        }
      })
      .catch(() => {
        if (vehicleRequest.current !== requestId) return;
        setLoadingVehicles(false);
        setVehicles([]);
        setSearchError(messages.errors.generic);
      });
  }

  function runSearch() {
    if (inline) setCustomerResultsOpen(true);
    startSearch(async () => {
      const result = await searchTransactionCustomersAction(query);
      if (result.status === "success") {
        setCustomers(result.data ?? []);
        setSearchError(null);
      } else if (result.status === "error") {
        setSearchError(result.message);
      }
    });
  }

  function chooseCustomer(customer: CustomerOption) {
    setSearchError(null);
    setCustomerResultsOpen(false);
    loadedCustomerId.current = customer.id;
    onCustomerChange(customer);
    onVehicleChange(null);
    loadVehicles(customer);
  }

  function clearCustomer() {
    vehicleRequest.current += 1;
    loadedCustomerId.current = null;
    setCustomerResultsOpen(false);
    setVehicles([]);
    setLoadingVehicles(false);
    onCustomerChange(null);
    onVehicleChange(null);
    if (inline) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }

  useEffect(() => {
    if (!selectedCustomer || loadedCustomerId.current === selectedCustomer.id) return;
    loadedCustomerId.current = selectedCustomer.id;
    loadVehicles(selectedCustomer);
    // loadVehicles only mutates refs and local state; reloading on identity would refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer?.id]);

  const searchField = (
    <div className="min-w-0 flex-1 space-y-1.5">
      <Label htmlFor="transaction-customer-search">{copy.customerSearchLabel}</Label>
      <Input
        ref={searchInputRef}
        id="transaction-customer-search"
        type="search"
        value={query}
        maxLength={120}
        placeholder={copy.customerSearchPlaceholder}
        onChange={(event) => {
          setQuery(event.target.value);
          if (inline) setCustomerResultsOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          runSearch();
        }}
      />
    </div>
  );

  const searchButton = (
    <Button type="button" variant="outline" disabled={searchPending} onClick={runSearch}>
      {searchPending ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <Search className="size-4" aria-hidden />
      )}
      {copy.customerSearchButton}
    </Button>
  );

  const inlineResults =
    inline && customerResultsOpen ? (
      <div
        role="region"
        aria-label={copy.customerResultsLabel}
        className="overflow-hidden rounded-lg border bg-background"
      >
        {searchPending ? (
          <p className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {messages.common.loading}
          </p>
        ) : customers.length === 0 ? (
          <p className="px-3 py-2.5 text-sm text-muted-foreground">
            {query ? copy.customerEmpty : copy.customerNoResults}
          </p>
        ) : (
          <ul className="max-h-64 divide-y overflow-y-auto">
            {customers.map((customer) => (
              <li key={customer.id}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-between gap-3 rounded-none px-3 py-2.5 text-left font-normal"
                  onClick={() => chooseCustomer(customer)}
                >
                  <span className="truncate font-medium">{customer.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {customer.phone || messages.common.notAvailable}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    ) : null;

  return (
    <section
      aria-labelledby={showHeading ? "transaction-customer-heading" : undefined}
      className="space-y-4"
    >
      {showHeading ? (
        <div>
          <h2 id="transaction-customer-heading" className="text-base font-semibold tracking-tight">
            {copy.customerSectionTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{copy.customerSectionDescription}</p>
        </div>
      ) : null}

      {selectedCustomer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground"
              aria-hidden
            >
              <UserRound className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{selectedCustomer.name}</p>
              <p className="text-xs text-muted-foreground">
                {copy.customerSelected}
                {selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ""}
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={clearCustomer}>
            <X className="size-4" aria-hidden />
            {copy.customerChange}
          </Button>
        </div>
      ) : inline ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {searchField}
            {searchButton}
          </div>
          {inlineResults}
        </>
      ) : (
        <Popover open={customerResultsOpen} onOpenChange={setCustomerResultsOpen}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {searchField}
            <PopoverTrigger asChild>{searchButton}</PopoverTrigger>
          </div>
          <PopoverContent
            align="start"
            className="w-(--radix-popover-trigger-width) p-0"
            aria-label={copy.customerResultsLabel}
          >
            <Command shouldFilter={false}>
              <CommandList>
                <CommandEmpty>
                  {searchPending
                    ? messages.common.loading
                    : query
                      ? copy.customerEmpty
                      : copy.customerNoResults}
                </CommandEmpty>
                {customers.map((customer) => (
                  <CommandItem
                    key={customer.id}
                    value={`${customer.name} ${customer.phone ?? ""}`}
                    onSelect={() => chooseCustomer(customer)}
                    className="justify-between"
                  >
                    <span className="font-medium">{customer.name}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {customer.phone || messages.common.notAvailable}
                    </span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}

      {searchError ? <StatusAlert tone="error">{searchError}</StatusAlert> : null}

      <div className={inline ? "space-y-1.5" : "space-y-1.5 sm:max-w-md"}>
        <Label htmlFor="transaction-vehicle">{copy.vehicleLabel}</Label>
        <Select
          value={selectedVehicleId}
          disabled={!selectedCustomer || loadingVehicles || vehicles.length === 0}
          onValueChange={(value) => {
            const vehicle = vehicles.find((item) => item.id === value) ?? null;
            onVehicleChange(vehicle);
          }}
        >
          <SelectTrigger id="transaction-vehicle" className="h-10 w-full">
            <SelectValue
              placeholder={loadingVehicles ? copy.vehicleLoading : copy.vehiclePlaceholder}
            />
          </SelectTrigger>
          <SelectContent>
            {vehicles.map((vehicle) => (
              <SelectItem key={vehicle.id} value={vehicle.id}>
                {[vehicle.plateNumber, vehicle.make, vehicle.model].filter(Boolean).join(" · ")}
                {vehicle.lastOdometer === null ? "" : ` · ${formatNumber(vehicle.lastOdometer)} km`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedCustomer && !loadingVehicles && vehicles.length === 0 ? (
          <p className="text-xs text-muted-foreground">{copy.vehicleEmpty}</p>
        ) : null}
      </div>
    </section>
  );
}
