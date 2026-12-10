import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { transactionListQuerySchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { listTransactionsPage } from "@/server/services/transactions";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { IndexListBody, IndexListCard } from "@/components/filters";
import { TransactionFilters } from "@/components/transactions/transaction-filters";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.transactions };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const financialRoles: Record<string, true> = { owner: true, admin: true, cashier: true };

function single(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function hrefWithout(
  params: Record<string, string | string[] | undefined>,
  remove: string[],
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (remove.includes(key)) continue;
    const item = single(value);
    if (item) search.set(key, item);
  }
  const query = search.toString();
  return query ? `/transactions?${query}` : "/transactions";
}

function nextHref(params: Record<string, string | string[] | undefined>, cursor: string): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "cursor") continue;
    const item = single(value);
    if (item) search.set(key, item);
  }
  search.set("cursor", cursor);
  return `/transactions?${search.toString()}`;
}

export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!financialRoles[context.role]) return <AccessDenied />;

  const params = await searchParams;

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.transactions.eyebrow}
          title={messages.transactions.title}
          description={messages.transactions.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const raw = {
    from: single(params.from) || undefined,
    to: single(params.to) || undefined,
    status: single(params.status) || "all",
    paymentStatus: single(params.paymentStatus) || "all",
    q: single(params.q) || undefined,
    customerId: single(params.customerId) || undefined,
    vehicleId: single(params.vehicleId) || undefined,
    cursor: single(params.cursor) || undefined,
    limit: "20",
  };
  const parsed = transactionListQuerySchema.safeParse(raw);
  const filtersInvalid = !parsed.success;
  const query = parsed.success
    ? parsed.data
    : transactionListQuerySchema.parse({
        status: "all",
        paymentStatus: "all",
        limit: "20",
      });

  const page = await listTransactionsPage(context.actor, context.activeOutlet.id, query);

  const hasFilters = Boolean(
    query.from ||
    query.to ||
    query.status !== "all" ||
    query.paymentStatus !== "all" ||
    query.q ||
    query.customerId ||
    query.vehicleId,
  );

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.transactions.eyebrow}
        title={messages.transactions.title}
        description={messages.transactions.subtitle}
        actions={
          <Button asChild>
            <Link href="/pos">
              <ReceiptText className="size-4" aria-hidden />
              {messages.transactions.newTransaction}
            </Link>
          </Button>
        }
      />

      {query.vehicleId || query.customerId ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {query.vehicleId ? (
            <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1">
              {messages.transactions.filters.vehicleChip}
              <Link
                href={hrefWithout(params, ["vehicleId", "cursor"])}
                className="font-medium underline-offset-4 hover:underline"
              >
                {messages.transactions.filters.removeVehicle}
              </Link>
            </span>
          ) : null}
          {query.customerId ? (
            <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1">
              {messages.transactions.filters.customerChip}
              <Link
                href={hrefWithout(params, ["customerId", "cursor"])}
                className="font-medium underline-offset-4 hover:underline"
              >
                {messages.transactions.filters.removeCustomer}
              </Link>
            </span>
          ) : null}
        </div>
      ) : null}

      <IndexListCard>
        <TransactionFilters
          values={{
            from: query.from,
            to: query.to,
            status: query.status,
            paymentStatus: query.paymentStatus,
            q: query.q,
          }}
        />
        <IndexListBody
          pagination={
            page.data.length > 0 && page.nextCursor ? (
              <CursorPagination nextHref={nextHref(params, page.nextCursor)} />
            ) : undefined
          }
        >
          {filtersInvalid ? (
            <div className="p-3">
              <StatusAlert tone="warning">{messages.transactions.filters.invalid}</StatusAlert>
            </div>
          ) : null}

          {page.data.length === 0 ? (
            hasFilters ? (
              <EmptyState
                illustration="no-results"
                title={messages.transactions.list.emptyFilteredTitle}
                description={messages.transactions.list.emptyFilteredDescription}
                action={
                  <Button asChild variant="outline">
                    <Link href="/transactions">{messages.transactions.filters.reset}</Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                illustration="empty-cart"
                title={messages.transactions.list.emptyTitle}
                description={messages.transactions.list.emptyDescription}
                action={
                  <Button asChild>
                    <Link href="/pos">{messages.transactions.newTransaction}</Link>
                  </Button>
                }
              />
            )
          ) : (
            <TransactionTable transactions={page.data} />
          )}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
