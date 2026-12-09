import { messages } from "@/lib/messages";
import {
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
};

export function TransactionFilters({ values }: { values: TransactionFilterValues }) {
  return (
    <IndexFilterBar label={messages.filters.label}>
      <FilterSearchField
        id="transaction-search"
        name="q"
        label={messages.transactions.filters.searchLabel}
        value={values.q ?? ""}
        defaultValue=""
        placeholder={messages.transactions.filters.searchPlaceholder}
        hint={messages.transactions.filters.searchHint}
        hintId="transaction-search-hint"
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
        value={values.status}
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
        value={values.paymentStatus}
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
