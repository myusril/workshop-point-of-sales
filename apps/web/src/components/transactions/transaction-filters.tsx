import Link from "next/link";
import { Search } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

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
    <form
      method="get"
      role="search"
      aria-label={messages.transactions.filters.apply}
      className="space-y-3 rounded-xl border bg-card p-3 shadow-sm"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="transaction-from">{messages.transactions.filters.from}</Label>
          <Input id="transaction-from" name="from" type="date" defaultValue={values.from ?? ""} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="transaction-to">{messages.transactions.filters.to}</Label>
          <Input id="transaction-to" name="to" type="date" defaultValue={values.to ?? ""} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="transaction-status">{messages.transactions.filters.status}</Label>
          <Select id="transaction-status" name="status" defaultValue={values.status}>
            <option value="all">{messages.transactions.filters.statusAll}</option>
            <option value="final">{messages.transactions.status.final}</option>
            <option value="void">{messages.transactions.status.void}</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="transaction-payment-status">
            {messages.transactions.filters.paymentStatus}
          </Label>
          <Select
            id="transaction-payment-status"
            name="paymentStatus"
            defaultValue={values.paymentStatus}
          >
            <option value="all">{messages.transactions.filters.paymentAll}</option>
            <option value="unpaid">{messages.transactions.paymentStatus.unpaid}</option>
            <option value="partial">{messages.transactions.paymentStatus.partial}</option>
            <option value="paid">{messages.transactions.paymentStatus.paid}</option>
          </Select>
        </div>
      </div>

      {values.customerId ? (
        <input type="hidden" name="customerId" value={values.customerId} />
      ) : null}
      {values.vehicleId ? <input type="hidden" name="vehicleId" value={values.vehicleId} /> : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor="transaction-search">{messages.transactions.filters.searchLabel}</Label>
          <Input
            id="transaction-search"
            name="q"
            type="search"
            defaultValue={values.q ?? ""}
            maxLength={120}
            placeholder={messages.transactions.filters.searchPlaceholder}
            aria-describedby="transaction-search-hint"
          />
          <p id="transaction-search-hint" className="text-xs text-muted-foreground">
            {messages.transactions.filters.searchHint}
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            <Search className="size-4" aria-hidden />
            {messages.transactions.filters.apply}
          </Button>
          <Button asChild variant="ghost">
            <Link href="/transactions">{messages.transactions.filters.reset}</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
