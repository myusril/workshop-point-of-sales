"use client";

import { useRef, useState, useTransition } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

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
  const vehicleRequest = useRef(0);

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
    onCustomerChange(customer);
    onVehicleChange(null);
    loadVehicles(customer);
  }

  return (
    <section aria-labelledby="transaction-customer-heading" className="space-y-4">
      <div>
        <h2 id="transaction-customer-heading" className="text-base font-semibold tracking-tight">
          {messages.transactions.create.customerSectionTitle}
        </h2>
        <p className="text-sm text-muted-foreground">
          {messages.transactions.create.customerSectionDescription}
        </p>
      </div>

      <input type="hidden" name="customerId" value={selectedCustomer?.id ?? ""} />
      <input type="hidden" name="vehicleId" value={selectedVehicleId} />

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
                {messages.transactions.create.customerSelected}
                {selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ""}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              vehicleRequest.current += 1;
              setVehicles([]);
              setLoadingVehicles(false);
              onCustomerChange(null);
              onVehicleChange(null);
            }}
          >
            <X className="size-4" aria-hidden />
            {messages.transactions.create.customerChange}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="transaction-customer-search">
                {messages.transactions.create.customerSearchLabel}
              </Label>
              <Input
                id="transaction-customer-search"
                type="search"
                value={query}
                maxLength={120}
                placeholder={messages.transactions.create.customerSearchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <Button type="button" variant="outline" disabled={searchPending} onClick={runSearch}>
              {searchPending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Search className="size-4" aria-hidden />
              )}
              {messages.transactions.create.customerSearchButton}
            </Button>
          </div>

          {customers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {query
                ? messages.transactions.create.customerEmpty
                : messages.transactions.create.customerNoResults}
            </p>
          ) : (
            <ul
              aria-label={messages.transactions.create.customerResultsLabel}
              className="max-h-56 divide-y overflow-y-auto rounded-lg border bg-card"
            >
              {customers.map((customer) => (
                <li key={customer.id}>
                  <button
                    type="button"
                    onClick={() => chooseCustomer(customer)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                  >
                    <span className="font-medium">{customer.name}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {customer.phone || messages.common.notAvailable}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {searchError ? (
        <p role="alert" className="text-sm text-destructive-text">
          {searchError}
        </p>
      ) : null}

      <div className="space-y-1.5 sm:max-w-md">
        <Label htmlFor="transaction-vehicle">{messages.transactions.create.vehicleLabel}</Label>
        <Select
          id="transaction-vehicle"
          value={selectedVehicleId}
          disabled={!selectedCustomer || loadingVehicles || vehicles.length === 0}
          onChange={(event) => {
            const vehicle = vehicles.find((item) => item.id === event.target.value) ?? null;
            onVehicleChange(vehicle);
          }}
        >
          <option value="">
            {loadingVehicles
              ? messages.transactions.create.vehicleLoading
              : messages.transactions.create.vehiclePlaceholder}
          </option>
          {vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {[vehicle.plateNumber, vehicle.make, vehicle.model].filter(Boolean).join(" · ")}
              {vehicle.lastOdometer === null ? "" : ` · ${formatNumber(vehicle.lastOdometer)} km`}
            </option>
          ))}
        </Select>
        {selectedCustomer && !loadingVehicles && vehicles.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {messages.transactions.create.vehicleEmpty}
          </p>
        ) : null}
      </div>
    </section>
  );
}
