import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, ClipboardList, Search } from "lucide-react";
import { purchaseOrderStatusFilterSchema, uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { listPurchaseOrdersPage } from "@/server/services/purchase-orders";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { TableAction } from "@/components/table-action";
import { PurchaseOrderStatusBadge } from "@/components/purchasing/status";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
export const metadata: Metadata = { title: messages.pages.purchaseOrders };

type SearchParams = Promise<{
  q?: string;
  status?: string;
  supplierId?: string;
  from?: string;
  to?: string;
  cursor?: string;
}>;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function ordersHref(filters: {
  q: string;
  status: string;
  supplierId: string;
  from: string;
  to: string;
  cursor?: string;
}): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.supplierId) params.set("supplierId", filters.supplierId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.cursor) params.set("cursor", filters.cursor);
  const query = params.toString();
  return query ? `/purchasing/purchase-orders?${query}` : "/purchasing/purchase-orders";
}

export default async function PurchaseOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.orders.title}
          description={messages.purchasing.orders.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 120);
  const parsedStatus = purchaseOrderStatusFilterSchema.safeParse(params.status);
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const supplierId =
    params.supplierId && uuidSchema.safeParse(params.supplierId).success ? params.supplierId : "";
  const rawFrom = params.from && isoDate.test(params.from) ? params.from : "";
  const rawTo = params.to && isoDate.test(params.to) ? params.to : "";
  const rangeInvalid = Boolean(rawFrom && rawTo && rawFrom > rawTo);
  const from = rangeInvalid ? "" : rawFrom;
  const to = rangeInvalid ? "" : rawTo;

  const [page, suppliers] = await Promise.all([
    listPurchaseOrdersPage(context.actor, context.activeOutlet.id, {
      q: q || undefined,
      status,
      ...(supplierId ? { supplierId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      cursor: params.cursor,
      limit: 20,
    }),
    listSuppliersPage(context.actor, context.activeOutlet.id, { status: "all", limit: 100 }),
  ]);
  const filtered = q !== "" || status !== "all" || supplierId !== "" || from !== "" || to !== "";

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.purchasing.eyebrow}
        title={messages.purchasing.orders.title}
        description={messages.purchasing.orders.subtitle}
        actions={
          <Button asChild>
            <Link href="/purchasing/purchase-orders/new">
              <ClipboardList className="size-4" aria-hidden />
              {messages.purchasing.orders.newOrder}
            </Link>
          </Button>
        }
      />

      <Card className="min-w-0 p-0">
        <form
          method="get"
          role="search"
          className="grid gap-3 p-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto]"
        >
          <div className="space-y-1.5">
            <Label htmlFor="po-search">{messages.purchasing.orders.searchLabel}</Label>
            <Input
              id="po-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={120}
              placeholder={messages.purchasing.orders.searchPlaceholder}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-status">{messages.purchasing.orders.filters.status}</Label>
            <Select name="status" defaultValue={status}>
              <SelectTrigger id="po-status" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{messages.purchasing.orders.filters.statusAll}</SelectItem>
                <SelectItem value="ordered">{messages.purchasing.status.ordered}</SelectItem>
                <SelectItem value="partially_received">
                  {messages.purchasing.status.partially_received}
                </SelectItem>
                <SelectItem value="received">{messages.purchasing.status.received}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-supplier">{messages.purchasing.orders.filters.supplier}</Label>
            <Select name="supplierId" defaultValue={supplierId || undefined}>
              <SelectTrigger id="po-supplier" className="h-10 w-full">
                <SelectValue placeholder={messages.purchasing.orders.filters.supplierAll} />
              </SelectTrigger>
              <SelectContent>
                {suppliers.data.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-from">{messages.purchasing.orders.filters.from}</Label>
            <Input id="po-from" name="from" type="date" defaultValue={rawFrom} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-to">{messages.purchasing.orders.filters.to}</Label>
            <Input id="po-to" name="to" type="date" defaultValue={rawTo} />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.purchasing.orders.filters.apply}
            </Button>
            {filtered || rangeInvalid ? (
              <Button asChild variant="ghost">
                <Link href="/purchasing/purchase-orders">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {rangeInvalid ? (
        <StatusAlert tone="error">{messages.purchasing.orders.filters.dateRange}</StatusAlert>
      ) : null}

      {page.data.length === 0 ? (
        filtered ? (
          <EmptyState
            illustration="no-results"
            title={messages.purchasing.orders.emptyFilteredTitle}
            description={messages.purchasing.orders.emptyFilteredDescription}
            action={
              <Button asChild variant="outline">
                <Link href="/purchasing/purchase-orders">{messages.common.reset}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={messages.purchasing.orders.emptyTitle}
            description={messages.purchasing.orders.emptyDescription}
            action={
              <Button asChild>
                <Link href="/purchasing/purchase-orders/new">
                  {messages.purchasing.orders.newOrder}
                </Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <Table aria-label={messages.purchasing.orders.table.caption}>
            <TableCaption>{messages.purchasing.orders.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.purchasing.orders.table.number}</TableHead>
                <TableHead>{messages.purchasing.orders.table.date}</TableHead>
                <TableHead>{messages.purchasing.orders.table.supplier}</TableHead>
                <TableHead>{messages.purchasing.orders.table.status}</TableHead>
                <TableHead className="text-right">
                  {messages.purchasing.orders.table.total}
                </TableHead>
                <TableHead>{messages.purchasing.orders.table.progress}</TableHead>
                <TableHead className="text-right">
                  {messages.purchasing.orders.table.action}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/purchasing/purchase-orders/${order.id}`}
                      className="tabular-nums underline-offset-4 hover:underline"
                    >
                      {order.poNumber}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(order.orderDate)}
                  </TableCell>
                  <TableCell>{order.supplier.name}</TableCell>
                  <TableCell>
                    <PurchaseOrderStatusBadge status={order.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(order.total)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {messages.purchasing.common.progress
                      .replace("{received}", String(order.receivedLineCount))
                      .replace("{total}", String(order.lineCount))}
                  </TableCell>
                  <TableCell className="text-right">
                    <TableAction
                      href={`/purchasing/purchase-orders/${order.id}`}
                      icon={ArrowUpRight}
                    >
                      {messages.common.open}
                    </TableAction>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {page.nextCursor ? (
            <CursorPagination
              nextHref={ordersHref({
                q,
                status,
                supplierId,
                from,
                to,
                cursor: page.nextCursor,
              })}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
