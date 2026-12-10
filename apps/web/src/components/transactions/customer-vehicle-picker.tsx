"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Search, X } from "lucide-react";
import {
  loadTransactionVehiclesAction,
  searchTransactionCustomersAction,
  type CustomerOption,
  type VehicleOption,
} from "@/app/(backoffice)/transactions/actions";
import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusAlert } from "@/components/status-alert";

const copy = messages.transactions.create;

/**
 * Ticket-only customer/vehicle sections for the POS service desk. The picker
 * renders inline results in the ticket; it never opens a Dialog or Popover.
 */
export function CustomerVehiclePicker({
  initialCustomers,
  selectedCustomer,
  selectedVehicleId,
  onCustomerChange,
  onVehicleChange,
}: {
  initialCustomers: CustomerOption[];
  selectedCustomer: CustomerOption | null;
  selectedVehicleId: string;
  onCustomerChange: (customer: CustomerOption | null) => void;
  onVehicleChange: (vehicle: VehicleOption | null) => void;
}) {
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
    setCustomerResultsOpen(true);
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
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }

  useEffect(() => {
    if (!selectedCustomer || loadedCustomerId.current === selectedCustomer.id) return;
    loadedCustomerId.current = selectedCustomer.id;
    loadVehicles(selectedCustomer);
    // loadVehicles only mutates refs and local state; reloading on identity would refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer?.id]);

  return (
    <>
      <section aria-labelledby="ticket-customer-heading" className="border-b px-4 py-3">
        <h2 id="ticket-customer-heading" className="flex items-center gap-2 text-sm font-semibold">
          <span className="text-primary tabular-nums">1</span>
          {messages.pos.sectionCustomer}
        </h2>

        <div className="mt-2">
          {selectedCustomer ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{selectedCustomer.name}</p>
                <p className="text-xs text-muted-foreground">
                  {copy.customerSelected}
                  {selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ""}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 bg-background"
                onClick={clearCustomer}
              >
                <X className="size-4" aria-hidden />
                {copy.customerChange}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="transaction-customer-search">{copy.customerSearchLabel}</Label>
                  <Input
                    ref={searchInputRef}
                    id="transaction-customer-search"
                    type="search"
                    value={query}
                    maxLength={120}
                    placeholder={copy.customerSearchPlaceholder}
                    className="h-11 bg-background"
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setCustomerResultsOpen(false);
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      runSearch();
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 bg-background"
                  disabled={searchPending}
                  onClick={runSearch}
                >
                  {searchPending ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Search className="size-4" aria-hidden />
                  )}
                  {copy.customerSearchButton}
                </Button>
              </div>

              {customerResultsOpen ? (
                <div
                  role="region"
                  aria-label={copy.customerResultsLabel}
                  className="mt-2 overflow-hidden rounded-lg border bg-background"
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
                            className="h-auto min-h-11 w-full justify-between gap-3 rounded-none px-3 py-2.5 text-left font-normal"
                            onClick={() => chooseCustomer(customer)}
                          >
                            <span className="truncate font-medium">{customer.name}</span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {customer.phone || messages.common.notAvailable}
                            </span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
        {searchError ? <StatusAlert tone="error">{searchError}</StatusAlert> : null}
      </section>

      <section aria-labelledby="ticket-vehicle-heading" className="border-b px-4 py-3">
        <h2 id="ticket-vehicle-heading" className="flex items-center gap-2 text-sm font-semibold">
          <span className="text-primary tabular-nums">2</span>
          {messages.pos.sectionVehicle}
        </h2>

        <div className="mt-2 space-y-1.5">
          <Label htmlFor="transaction-vehicle">{copy.vehicleLabel}</Label>
          <Select
            value={selectedVehicleId}
            disabled={!selectedCustomer || loadingVehicles || vehicles.length === 0}
            onValueChange={(value) => {
              const vehicle = vehicles.find((item) => item.id === value) ?? null;
              onVehicleChange(vehicle);
            }}
          >
            <SelectTrigger id="transaction-vehicle" className="h-10 w-full bg-background">
              <SelectValue
                placeholder={loadingVehicles ? copy.vehicleLoading : copy.vehiclePlaceholder}
              />
            </SelectTrigger>
            <SelectContent>
              {vehicles.map((vehicle) => (
                <SelectItem key={vehicle.id} value={vehicle.id}>
                  {[vehicle.plateNumber, vehicle.make, vehicle.model].filter(Boolean).join(" · ")}
                  {vehicle.lastOdometer === null
                    ? ""
                    : ` · ${formatNumber(vehicle.lastOdometer)} km`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedCustomer && !loadingVehicles && vehicles.length === 0 ? (
            <p className="text-xs text-muted-foreground">{copy.vehicleEmpty}</p>
          ) : null}
        </div>
      </section>
    </>
  );
}
