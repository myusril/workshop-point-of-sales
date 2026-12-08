import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import type { Customer, RestrictedCustomer } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { listCustomersPage } from "@/server/services/customers";
import { CustomerDialog } from "@/components/customers/customer-dialog";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { StatusAlert } from "@/components/status-alert";
import { TableAction } from "@/components/table-action";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.customers };

type SearchParams = Promise<{ q?: string; cursor?: string }>;

function listHref(q: string, cursor?: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return query ? `/customers?${query}` : "/customers";
}

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 120);
  const canReadPii = context.canReadCustomerPii;
  const canWrite = context.canWriteCustomers;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.customers.eyebrow}
          title={messages.customers.title}
          description={messages.customers.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const page = await listCustomersPage(context.actor, context.activeOutlet.id, {
    q: q || undefined,
    cursor: params.cursor,
    limit: 20,
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.customers.eyebrow}
        title={messages.customers.title}
        description={canReadPii ? messages.customers.subtitle : messages.customers.subtitleMechanic}
        actions={
          <>
            {context.canImportMasterData ? (
              <Button asChild variant="outline">
                <Link href="/import">{messages.customers.importLink}</Link>
              </Button>
            ) : null}
            {canWrite ? <CustomerDialog mode="create" showIcon /> : null}
          </>
        }
      />

      {canReadPii ? null : (
        <StatusAlert tone="info">{messages.customers.mechanicNotice}</StatusAlert>
      )}

      <Card className="min-w-0 p-0">
        <form
          method="get"
          role="search"
          className="flex flex-col gap-2 p-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="customer-search">{messages.customers.searchLabel}</Label>
            <Input
              id="customer-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={120}
              placeholder={
                canReadPii
                  ? messages.customers.searchPlaceholder
                  : messages.customers.searchPlaceholderMechanic
              }
              aria-describedby="customer-search-hint"
            />
            <p id="customer-search-hint" className="text-xs text-muted-foreground">
              {canReadPii ? messages.customers.searchHint : messages.customers.searchHintMechanic}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.common.search}
            </Button>
            {q ? (
              <Button asChild type="button" variant="ghost">
                <Link href="/customers">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {page.data.length === 0 ? (
        q ? (
          <EmptyState
            illustration="no-results"
            title={messages.customers.emptyFilteredTitle}
            description={messages.customers.emptyFilteredDescription}
            action={
              <Button asChild variant="outline">
                <Link href="/customers">{messages.common.reset}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={messages.customers.emptyTitle}
            description={messages.customers.emptyDescription}
            action={canWrite ? <CustomerDialog mode="create" showIcon /> : undefined}
          />
        )
      ) : (
        <>
          <Table>
            <TableCaption>{messages.customers.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.customers.table.name}</TableHead>
                {canReadPii ? (
                  <>
                    <TableHead>{messages.customers.table.phone}</TableHead>
                    <TableHead>{messages.customers.table.email}</TableHead>
                  </>
                ) : null}
                <TableHead className="text-right">{messages.customers.table.action}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((customer: Customer | RestrictedCustomer) => {
                const full = "phone" in customer;
                return (
                  <TableRow key={customer.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/customers/${customer.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {customer.name}
                      </Link>
                    </TableCell>
                    {canReadPii ? (
                      <>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {full ? customer.phone : messages.common.notAvailable}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {full && customer.email ? customer.email : messages.common.notAvailable}
                        </TableCell>
                      </>
                    ) : null}
                    <TableCell className="text-right">
                      <TableAction href={`/customers/${customer.id}`} icon={ArrowUpRight}>
                        {messages.common.open}
                      </TableAction>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {page.nextCursor ? <CursorPagination nextHref={listHref(q, page.nextCursor)} /> : null}
        </>
      )}
    </div>
  );
}
