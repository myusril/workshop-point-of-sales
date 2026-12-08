import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import type { Part, RestrictedPart, StockRow } from "@workshop/contracts";
import { getBackofficeContext, type BackofficeContext } from "@/lib/backoffice-context";
import { formatMoney, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { listPartsPage } from "@/server/services/parts";
import { listStockPage } from "@/server/services/stock";
import { AccessDenied } from "@/components/access-denied";
import { EmptyState } from "@/components/empty-state";
import { InventoryTabs } from "@/components/inventory/inventory-tabs";
import { PartDialog } from "@/components/inventory/part-dialog";
import { StockAdjustDialog } from "@/components/inventory/stock-adjust-dialog";
import { StockHistoryDialog } from "@/components/inventory/stock-history-dialog";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CursorPagination } from "@/components/cursor-pagination";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
export const metadata: Metadata = { title: messages.pages.inventory };

type SearchParams = Promise<{
  view?: string;
  q?: string;
  cursor?: string;
  lowStock?: string;
  includeInactive?: string;
}>;

function catalogueHref(q: string, includeInactive: boolean, cursor?: string): string {
  const params = new URLSearchParams({ view: "katalog" });
  if (q) params.set("q", q);
  if (includeInactive) params.set("includeInactive", "true");
  if (cursor) params.set("cursor", cursor);
  return `/inventory?${params.toString()}`;
}

function stockHref(q: string, lowStock: boolean, cursor?: string): string {
  const params = new URLSearchParams({ view: "stok" });
  if (q) params.set("q", q);
  if (lowStock) params.set("lowStock", "true");
  if (cursor) params.set("cursor", cursor);
  return `/inventory?${params.toString()}`;
}

function PartStatus({ active }: { active: boolean }) {
  return (
    <Badge
      variant={active ? "secondary" : "outline"}
      className={active ? "" : "text-muted-foreground"}
    >
      {active
        ? messages.inventory.catalogue.activeBadge
        : messages.inventory.catalogue.inactiveBadge}
    </Badge>
  );
}

function StockStatus({ lowStock }: { lowStock: boolean }) {
  return (
    <Badge
      variant={lowStock ? "outline" : "secondary"}
      className={lowStock ? "border-destructive/40 text-destructive-text" : ""}
    >
      {lowStock ? messages.inventory.stock.lowStockBadge : messages.inventory.stock.normalBadge}
    </Badge>
  );
}

export default async function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.canViewInventory) {
    return <AccessDenied />;
  }

  const params = await searchParams;
  const view = params.view === "stok" ? "stock" : "catalogue";
  const q = (params.q ?? "").trim().slice(0, 120);
  const includeInactive = params.includeInactive === "true";
  const lowStock = params.lowStock === "true";

  const headerActions = (
    <>
      {context.canImportMasterData ? (
        <Button asChild variant="outline">
          <Link href="/import">{messages.inventory.importLink}</Link>
        </Button>
      ) : null}
      {view === "catalogue" && context.canManageParts ? (
        <PartDialog mode="create" showIcon />
      ) : null}
    </>
  );

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.inventory.eyebrow}
        title={messages.inventory.title}
        description={messages.inventory.subtitle}
        actions={headerActions}
      />

      <InventoryTabs active={view} />

      {view === "catalogue" ? (
        <CatalogueView
          q={q}
          includeInactive={includeInactive}
          cursor={params.cursor}
          canManageParts={context.canManageParts}
          context={context}
        />
      ) : (
        <StockView
          q={q}
          lowStock={lowStock}
          cursor={params.cursor}
          outletId={context.activeOutlet?.id}
          canAdjustStock={context.canAdjustStock}
          context={context}
        />
      )}
    </div>
  );
}

async function CatalogueView({
  q,
  includeInactive,
  cursor,
  canManageParts,
  context,
}: {
  q: string;
  includeInactive: boolean;
  cursor?: string;
  canManageParts: boolean;
  context: BackofficeContext;
}) {
  const page = await listPartsPage(context.actor, {
    q: q || undefined,
    cursor,
    limit: 20,
    includeInactive: includeInactive || undefined,
  });

  return (
    <div className="min-w-0 space-y-6">
      {canManageParts ? null : (
        <StatusAlert tone="info">{messages.inventory.catalogue.referenceOnly}</StatusAlert>
      )}

      <Card className="min-w-0 p-0">
        <form
          method="get"
          role="search"
          className="flex flex-col gap-3 p-3 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="view" value="katalog" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="part-search">{messages.inventory.catalogue.searchLabel}</Label>
            <Input
              id="part-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={120}
              placeholder={messages.inventory.catalogue.searchPlaceholder}
              aria-describedby="part-search-hint"
            />
            <p id="part-search-hint" className="text-xs text-muted-foreground">
              {messages.inventory.catalogue.searchHint}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <Checkbox
                id="inventory-include-inactive"
                name="includeInactive"
                value="true"
                defaultChecked={includeInactive}
              />
              <Label htmlFor="inventory-include-inactive" className="font-normal">
                {messages.inventory.catalogue.includeInactive}
              </Label>
            </div>
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.common.search}
            </Button>
            {q || includeInactive ? (
              <Button asChild type="button" variant="ghost">
                <Link href="/inventory?view=katalog">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {page.data.length === 0 ? (
        q || includeInactive ? (
          <EmptyState
            illustration="no-results"
            title={messages.inventory.catalogue.emptyFilteredTitle}
            description={messages.inventory.catalogue.emptyFilteredDescription}
            action={
              <Button asChild variant="outline">
                <Link href="/inventory?view=katalog">{messages.common.reset}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={messages.inventory.catalogue.emptyTitle}
            description={messages.inventory.catalogue.emptyDescription}
            action={canManageParts ? <PartDialog mode="create" showIcon /> : undefined}
          />
        )
      ) : (
        <>
          <Table>
            <TableCaption>{messages.inventory.catalogue.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.inventory.catalogue.table.sku}</TableHead>
                <TableHead>{messages.inventory.catalogue.table.name}</TableHead>
                <TableHead>{messages.inventory.catalogue.table.unit}</TableHead>
                <TableHead className="text-right">
                  {messages.inventory.catalogue.table.costPrice}
                </TableHead>
                <TableHead className="text-right">
                  {messages.inventory.catalogue.table.sellingPrice}
                </TableHead>
                <TableHead>{messages.inventory.catalogue.table.status}</TableHead>
                {canManageParts ? (
                  <TableHead className="text-right">
                    {messages.inventory.catalogue.table.action}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((part: Part | RestrictedPart) => {
                const priced = "costPrice" in part ? part : null;
                return (
                  <TableRow key={part.id}>
                    <TableCell className="font-medium tabular-nums">{part.sku}</TableCell>
                    <TableCell>{part.name}</TableCell>
                    <TableCell className="text-muted-foreground">{part.unit}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {priced ? formatMoney(priced.costPrice) : messages.common.notAvailable}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {priced ? formatMoney(priced.sellingPrice) : messages.common.notAvailable}
                    </TableCell>
                    <TableCell>
                      <PartStatus active={part.isActive} />
                    </TableCell>
                    {canManageParts ? (
                      <TableCell className="text-right">
                        {priced ? (
                          <PartDialog
                            mode="edit"
                            part={priced}
                            triggerLabel={messages.common.edit}
                            triggerVariant="ghost"
                            showIcon
                          />
                        ) : (
                          messages.common.notAvailable
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {page.nextCursor ? (
            <CursorPagination nextHref={catalogueHref(q, includeInactive, page.nextCursor)} />
          ) : null}
        </>
      )}
    </div>
  );
}

async function StockView({
  q,
  lowStock,
  cursor,
  outletId,
  canAdjustStock,
  context,
}: {
  q: string;
  lowStock: boolean;
  cursor?: string;
  outletId?: string;
  canAdjustStock: boolean;
  context: BackofficeContext;
}) {
  if (!outletId) {
    return <NoOutlet description={messages.inventory.stock.noOutletDescription} />;
  }

  const page = await listStockPage(context.actor, outletId, {
    q: q || undefined,
    cursor,
    limit: 20,
    lowStock: lowStock || undefined,
  });

  return (
    <div className="min-w-0 space-y-6">
      <Card className="min-w-0 p-0">
        <form
          method="get"
          role="search"
          className="flex flex-col gap-3 p-3 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="view" value="stok" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="stock-search">{messages.inventory.stock.searchLabel}</Label>
            <Input
              id="stock-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={120}
              placeholder={messages.inventory.stock.searchPlaceholder}
              aria-describedby="stock-search-hint"
            />
            <p id="stock-search-hint" className="text-xs text-muted-foreground">
              {messages.inventory.stock.searchHint}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <Checkbox
                id="inventory-low-stock"
                name="lowStock"
                value="true"
                defaultChecked={lowStock}
              />
              <Label htmlFor="inventory-low-stock" className="font-normal">
                {messages.inventory.stock.lowStockOnly}
              </Label>
            </div>
            <Button type="submit" variant="outline">
              <Search className="size-4" aria-hidden />
              {messages.common.search}
            </Button>
            {q || lowStock ? (
              <Button asChild type="button" variant="ghost">
                <Link href="/inventory?view=stok">{messages.common.reset}</Link>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {page.data.length === 0 ? (
        q || lowStock ? (
          <EmptyState
            illustration="no-results"
            title={messages.inventory.stock.emptyFilteredTitle}
            description={messages.inventory.stock.emptyFilteredDescription}
            action={
              <Button asChild variant="outline">
                <Link href="/inventory?view=stok">{messages.common.reset}</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={messages.inventory.stock.emptyTitle}
            description={messages.inventory.stock.emptyDescription}
          />
        )
      ) : (
        <>
          <Table>
            <TableCaption>{messages.inventory.stock.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.inventory.stock.table.part}</TableHead>
                <TableHead>{messages.inventory.stock.table.sku}</TableHead>
                <TableHead className="text-right">
                  {messages.inventory.stock.table.onHand}
                </TableHead>
                <TableHead className="text-right">
                  {messages.inventory.stock.table.minimum}
                </TableHead>
                <TableHead>{messages.inventory.stock.table.status}</TableHead>
                <TableHead className="text-right">
                  {messages.inventory.stock.table.action}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((row: StockRow) => (
                <TableRow key={row.part.id}>
                  <TableCell className="font-medium">{row.part.name}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {row.part.sku}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-medium tabular-nums",
                      row.lowStock ? "text-destructive-text" : "",
                    )}
                  >
                    {formatQuantity(row.quantityOnHand)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {formatQuantity(row.minimumQuantity)}
                  </TableCell>
                  <TableCell>
                    <StockStatus lowStock={row.lowStock} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-nowrap items-center justify-end gap-1">
                      <StockHistoryDialog row={row} />
                      {canAdjustStock ? <StockAdjustDialog row={row} /> : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {page.nextCursor ? (
            <CursorPagination nextHref={stockHref(q, lowStock, page.nextCursor)} />
          ) : null}
        </>
      )}
    </div>
  );
}
