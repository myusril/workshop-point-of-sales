import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Wallet } from "lucide-react";
import { supplierInvoiceStatusFilterSchema, uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { listSupplierInvoicesPage } from "@/server/services/supplier-invoices";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import {
  FilterDatePair,
  FilterSearchField,
  FilterSelectField,
  IndexFilterBar,
  IndexListBody,
  IndexListCard,
} from "@/components/filters";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { TableAction } from "@/components/table-action";
import {
  AgingBucketBadge,
  daysOverdueLabel,
  PayableStatusBadge,
} from "@/components/purchasing/status";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";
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
export const metadata: Metadata = { title: messages.pages.payables };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  supplierId?: string;
  dueFrom?: string;
  dueTo?: string;
  cursor?: string;
}>;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function payablesHref(filters: {
  q: string;
  status: string;
  supplierId: string;
  dueFrom: string;
  dueTo: string;
  cursor?: string;
}): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.supplierId) params.set("supplierId", filters.supplierId);
  if (filters.dueFrom) params.set("dueFrom", filters.dueFrom);
  if (filters.dueTo) params.set("dueTo", filters.dueTo);
  if (filters.cursor) params.set("cursor", filters.cursor);
  const query = params.toString();
  return query ? `/purchasing/payables?${query}` : "/purchasing/payables";
}

export default async function PayablesPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.payables.title}
          description={messages.purchasing.payables.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 120);
  const parsedStatus = supplierInvoiceStatusFilterSchema.safeParse(params.status);
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const supplierId =
    params.supplierId && uuidSchema.safeParse(params.supplierId).success ? params.supplierId : "";
  const rawDueFrom = params.dueFrom && isoDate.test(params.dueFrom) ? params.dueFrom : "";
  const rawDueTo = params.dueTo && isoDate.test(params.dueTo) ? params.dueTo : "";
  const rangeInvalid = Boolean(rawDueFrom && rawDueTo && rawDueFrom > rawDueTo);
  const dueFrom = rangeInvalid ? "" : rawDueFrom;
  const dueTo = rangeInvalid ? "" : rawDueTo;

  const [page, suppliers] = await Promise.all([
    listSupplierInvoicesPage(context.actor, context.activeOutlet.id, {
      q: q || undefined,
      status,
      ...(supplierId ? { supplierId } : {}),
      ...(dueFrom ? { dueFrom } : {}),
      ...(dueTo ? { dueTo } : {}),
      cursor: params.cursor,
      limit: 20,
    }),
    listSuppliersPage(context.actor, context.activeOutlet.id, { status: "all", limit: 100 }),
  ]);
  const filtered =
    q !== "" || status !== "all" || supplierId !== "" || dueFrom !== "" || dueTo !== "";

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.purchasing.eyebrow}
        title={messages.purchasing.payables.title}
        description={messages.purchasing.payables.subtitle}
        actions={
          <Button asChild variant="outline">
            <Link href="/purchasing/aging">
              <Wallet className="size-4" aria-hidden />
              {messages.purchasing.aging.title}
            </Link>
          </Button>
        }
      />

      <IndexListCard>
        <IndexFilterBar label={messages.filters.label}>
          <FilterSearchField
            id="payable-search"
            name="q"
            label={messages.purchasing.payables.searchLabel}
            value={q}
            placeholder={messages.purchasing.payables.searchPlaceholder}
          />
          <FilterSelectField
            id="payable-status"
            name="status"
            label={messages.purchasing.payables.filters.status}
            value={status}
            options={[
              { value: "all", label: messages.purchasing.payables.filters.statusAll },
              { value: "unpaid", label: messages.purchasing.payableStatus.unpaid },
              { value: "partial", label: messages.purchasing.payableStatus.partial },
              { value: "paid", label: messages.purchasing.payableStatus.paid },
              { value: "void", label: messages.purchasing.payableStatus.void },
            ]}
          />
          <FilterSelectField
            id="payable-supplier"
            name="supplierId"
            label={messages.purchasing.payables.filters.supplier}
            value={supplierId}
            defaultValue=""
            placeholder={messages.purchasing.payables.filters.supplierAll}
            options={suppliers.data.map((supplier) => ({
              value: supplier.id,
              label: supplier.name,
            }))}
          />
          <FilterDatePair
            fromId="payable-due-from"
            toId="payable-due-to"
            fromName="dueFrom"
            toName="dueTo"
            fromLabel={messages.purchasing.payables.filters.dueFrom}
            toLabel={messages.purchasing.payables.filters.dueTo}
            from={rawDueFrom}
            to={rawDueTo}
          />
        </IndexFilterBar>

        <IndexListBody
          pagination={
            page.data.length > 0 && page.nextCursor ? (
              <CursorPagination
                nextHref={payablesHref({
                  q,
                  status,
                  supplierId,
                  dueFrom,
                  dueTo,
                  cursor: page.nextCursor,
                })}
              />
            ) : undefined
          }
        >
          {rangeInvalid ? (
            <StatusAlert tone="error">{messages.purchasing.payables.filters.dateRange}</StatusAlert>
          ) : null}

          {page.data.length === 0 ? (
            filtered ? (
              <EmptyState
                illustration="no-results"
                title={messages.purchasing.payables.emptyFilteredTitle}
                description={messages.purchasing.payables.emptyFilteredDescription}
                action={
                  <Button asChild variant="outline">
                    <Link href="/purchasing/payables">{messages.common.reset}</Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title={messages.purchasing.payables.emptyTitle}
                description={messages.purchasing.payables.emptyDescription}
                action={
                  <Button asChild variant="outline">
                    <Link href="/purchasing/purchase-orders">
                      {messages.purchasing.orders.title}
                    </Link>
                  </Button>
                }
              />
            )
          ) : (
            <>
              <Table aria-label={messages.purchasing.payables.table.caption}>
                <TableCaption>{messages.purchasing.payables.table.caption}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{messages.purchasing.payables.table.invoice}</TableHead>
                    <TableHead>{messages.purchasing.payables.table.supplier}</TableHead>
                    <TableHead>{messages.purchasing.payables.table.order}</TableHead>
                    <TableHead>{messages.purchasing.payables.table.due}</TableHead>
                    <TableHead className="text-right">
                      {messages.purchasing.payables.table.total}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.purchasing.payables.table.paid}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.purchasing.payables.table.outstanding}
                    </TableHead>
                    <TableHead>{messages.purchasing.payables.table.status}</TableHead>
                    <TableHead>{messages.purchasing.payables.table.aging}</TableHead>
                    <TableHead className="text-right">
                      {messages.purchasing.payables.table.action}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.data.map((payable) => (
                    <TableRow key={payable.id}>
                      <TableCell className="font-medium">
                        <Link
                          href={`/purchasing/payables/${payable.id}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {payable.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{payable.supplier.name}</TableCell>
                      <TableCell>
                        <Link
                          href={`/purchasing/purchase-orders/${payable.purchaseOrder.id}`}
                          className="tabular-nums underline-offset-4 hover:underline"
                        >
                          {payable.purchaseOrder.poNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDate(payable.dueDate)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(payable.total)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(payable.paidAmount)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatMoney(payable.outstanding)}
                      </TableCell>
                      <TableCell>
                        <PayableStatusBadge status={payable.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <AgingBucketBadge bucket={payable.bucket} />
                          <span className="text-xs text-muted-foreground">
                            {daysOverdueLabel(payable.daysOverdue)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <TableAction
                          href={`/purchasing/payables/${payable.id}`}
                          icon={ArrowUpRight}
                        >
                          {messages.common.open}
                        </TableAction>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </IndexListBody>
      </IndexListCard>
    </div>
  );
}
