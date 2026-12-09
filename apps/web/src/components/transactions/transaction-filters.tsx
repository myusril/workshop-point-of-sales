import { messages } from "@/lib/messages";
import {
  FilterActions,
  FilterDatePair,
  FilterSearchField,
  FilterSelectField,
  IndexFilterBar,
} from "@/components/filters";

export type TransactionFilterValues = {
  from?: string;
  to?: string;
  status: "final" | "void" | "all";
  paymentStatus: "unpaid" | "partial" | "paid" | "all";
  q?: string;
  customerId?: string;
  vehicleId?: string;
};

export function TransactionFilters({ values }: { values: TransactionFilterValues }) {
  return (
    <IndexFilterBar
      label={messages.filters.label}
      actions={
        <FilterActions
          applyLabel={messages.transactions.filters.apply}
          resetHref="/transactions"
          resetLabel={messages.transactions.filters.reset}
        />
      }
    >
      {values.customerId ? (
        <input type="hidden" name="customerId" value={values.customerId} />
      ) : null}
      {values.vehicleId ? <input type="hidden" name="vehicleId" value={values.vehicleId} /> : null}

      <FilterSearchField
        id="transaction-search"
        name="q"
        label={messages.transactions.filters.searchLabel}
        defaultValue={values.q ?? ""}
        placeholder={messages.transactions.filters.searchPlaceholder}
        hint={messages.transactions.filters.searchHint}
        hintId="transaction-search-hint"
        className="md:col-span-2"
      />
      <FilterDatePair
        fromId="transaction-from"
        toId="transaction-to"
        fromName="from"
        toName="to"
        fromLabel={messages.transactions.filters.from}
        toLabel={messages.transactions.filters.to}
        from={values.from ?? ""}
        to={values.to ?? ""}
      />
      <FilterSelectField
        id="transaction-status"
        name="status"
        label={messages.transactions.filters.status}
        defaultValue={values.status}
        options={[
          { value: "all", label: messages.transactions.filters.statusAll },
          { value: "final", label: messages.transactions.status.final },
          { value: "void", label: messages.transactions.status.void },
        ]}
      />
      <FilterSelectField
        id="transaction-payment-status"
        name="paymentStatus"
        label={messages.transactions.filters.paymentStatus}
        defaultValue={values.paymentStatus}
        options={[
          { value: "all", label: messages.transactions.filters.paymentAll },
          { value: "unpaid", label: messages.transactions.paymentStatus.unpaid },
          { value: "partial", label: messages.transactions.paymentStatus.partial },
          { value: "paid", label: messages.transactions.paymentStatus.paid },
        ]}
      />
    </IndexFilterBar>
  );
}
