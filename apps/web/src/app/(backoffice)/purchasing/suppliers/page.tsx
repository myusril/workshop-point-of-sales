import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Search, Truck } from "lucide-react";
import { supplierStatusFilterSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate } from "@/lib/format";
import { messages } from "@/lib/messages";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { TableAction } from "@/components/table-action";
import { Badge } from "@/components/ui/badge";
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
export const metadata: Metadata = { title: messages.pages.suppliers };

type SearchParams = Promise<{ q?: string; status?: string; cursor?: string }>;

function suppliersHref(status: string, q: string, cursor?: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status !== "active") params.set("status", status);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return query ? `/purchasing/suppliers?${query}` : "/purchasing/suppliers";
}

export default async function SuppliersPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.suppliers.title}
          description={messages.purchasing.suppliers.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 120);
  const parsedStatus = supplierStatusFilterSchema.safeParse(params.status);
  const status = parsedStatus.success ? parsedStatus.data : "active";
  const page = await listSuppliersPage(context.actor, context.activeOutlet.id, {
    q: q || undefined,
    status,
    cursor: params.cursor,
    limit: 20,
  });
  const filtered = q !== "" || status !== "active";

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.purchasing.eyebrow}
        title={messages.purchasing.suppliers.title}
        description={messages.purchasing.suppliers.subtitle}
        actions={
          <Button asChild>
            <Link href="/purchasing/suppliers/new">
              <Truck className="size-4" aria-hidden />
              {messages.purchasing.suppliers.newSupplier}
            </Link>
          </Button>
        }
      />

      <Card className="min-w-0 p-0">
        <form
          method="get"
          role="search"
          className="flex flex-col gap-2 p-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="supplier-search">{messages.purchasing.suppliers.searchLabel}</Label>
            <Input
              id="supplier-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={120}
              placeholder={messages.purchasing.suppliers.searchPlaceholder}
            />
          </div>
          <div className="space-y-1.5 sm:w-48">
            <Label htmlFor="supplier-status">{messages.purchasing.suppliers.statusLabel}</Label>
            <Select name="status" defaultValue={status}>
              <SelectTrigger id="supplier-status" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{messages.common.active}</SelectItem>
                <SelectItem value="inactive">{messages.common.inactive}</SelectItem>
                <SelectItem value="all">{messages.purchasing.suppliers.statusAll}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.common.search}
            </Button>
            {filtered ? (
              <Button asChild type="button" variant="ghost">
                <Link href="/purchasing/suppliers">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {page.data.length === 0 ? (
        filtered ? (
          <EmptyState
            illustration="no-results"
            title={messages.purchasing.suppliers.emptyFilteredTitle}
            description={messages.purchasing.suppliers.emptyFilteredDescription}
            action={
              <Button asChild variant="outline">
                <Link href="/purchasing/suppliers">{messages.common.reset}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={messages.purchasing.suppliers.emptyTitle}
            description={messages.purchasing.suppliers.emptyDescription}
            action={
              <Button asChild>
                <Link href="/purchasing/suppliers/new">
                  {messages.purchasing.suppliers.newSupplier}
                </Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <Table aria-label={messages.purchasing.suppliers.table.caption}>
            <TableCaption>{messages.purchasing.suppliers.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.purchasing.suppliers.table.name}</TableHead>
                <TableHead>{messages.purchasing.suppliers.table.contact}</TableHead>
                <TableHead>{messages.purchasing.suppliers.table.phone}</TableHead>
                <TableHead>{messages.purchasing.suppliers.table.email}</TableHead>
                <TableHead>{messages.purchasing.suppliers.table.status}</TableHead>
                <TableHead>{messages.purchasing.suppliers.table.updated}</TableHead>
                <TableHead className="text-right">
                  {messages.purchasing.suppliers.table.action}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((supplier) => (
                <TableRow key={supplier.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/purchasing/suppliers/${supplier.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {supplier.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {supplier.contactName ?? messages.common.notAvailable}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {supplier.phone ?? messages.common.notAvailable}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {supplier.email ?? messages.common.notAvailable}
                  </TableCell>
                  <TableCell>
                    <Badge variant={supplier.isActive ? "secondary" : "outline"}>
                      {supplier.isActive ? messages.common.active : messages.common.inactive}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(supplier.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <TableAction href={`/purchasing/suppliers/${supplier.id}`} icon={ArrowUpRight}>
                      {messages.common.open}
                    </TableAction>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {page.nextCursor ? (
            <CursorPagination nextHref={suppliersHref(status, q, page.nextCursor)} />
          ) : null}
        </>
      )}
    </div>
  );
}
