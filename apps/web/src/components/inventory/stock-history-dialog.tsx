"use client";

import { useRef, useState } from "react";
import { History, LoaderCircle } from "lucide-react";
import type { StockMovement, StockRow } from "@workshop/contracts";
import { formatDateTime, formatMoney, formatSignedQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { loadStockMovementsAction } from "@/app/(backoffice)/inventory/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function StockHistoryDialog({ row }: { row: StockRow }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<StockMovement[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  async function loadFirst() {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError(null);
    setItems([]);
    setCursor(undefined);
    try {
      const result = await loadStockMovementsAction(row.part.id);
      if (requestId.current !== id) return;
      if (result.status === "success") {
        setItems(result.data?.data ?? []);
        setCursor(result.data?.nextCursor);
      } else if (result.status === "error") {
        setError(result.message);
      }
    } catch {
      if (requestId.current === id) setError(messages.inventory.history.error);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }

  async function loadMore() {
    if (!cursor || loading) return;
    const id = requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loadStockMovementsAction(row.part.id, cursor);
      if (requestId.current !== id) return;
      if (result.status === "success" && result.data) {
        setItems((current) => [...current, ...result.data!.data]);
        setCursor(result.data.nextCursor);
      } else if (result.status === "error") {
        setError(result.message);
      }
    } catch {
      if (requestId.current === id) setError(messages.inventory.history.error);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }

  function onOpenChange(next: boolean) {
    if (!next) requestId.current += 1;
    setOpen(next);
  }

  function openHistory() {
    setOpen(true);
    void loadFirst();
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={openHistory}>
        <History className="size-4" aria-hidden />
        {messages.inventory.stock.history}
      </Button>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={messages.inventory.history.title}
        description={`${row.part.name} · ${row.part.sku}`}
        size="xl"
      >
        {open ? (
          <div className="space-y-4">
            {error ? (
              <div className="space-y-2">
                <Alert variant="error" role="alert">
                  {error}
                </Alert>
                <Button type="button" variant="outline" size="sm" onClick={loadFirst}>
                  {messages.common.retry}
                </Button>
              </div>
            ) : null}

            {loading && items.length === 0 ? (
              <p
                role="status"
                className="flex items-center gap-2 py-8 text-sm text-muted-foreground"
              >
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                {messages.common.loading}
              </p>
            ) : items.length === 0 && !error ? (
              <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center">
                <p className="text-sm font-medium">{messages.inventory.history.emptyTitle}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {messages.inventory.history.emptyDescription}
                </p>
              </div>
            ) : items.length > 0 ? (
              <Table>
                <TableCaption>{messages.inventory.history.table.caption}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{messages.inventory.history.table.date}</TableHead>
                    <TableHead>{messages.inventory.history.table.type}</TableHead>
                    <TableHead className="text-right">
                      {messages.inventory.history.table.delta}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.inventory.history.table.unitCost}
                    </TableHead>
                    <TableHead>{messages.inventory.history.table.note}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((movement) => (
                    <TableRow key={movement.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDateTime(movement.createdAt)}
                      </TableCell>
                      <TableCell>{messages.inventory.history.types[movement.type]}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-medium tabular-nums",
                          movement.quantityDelta.startsWith("-")
                            ? "text-destructive-text"
                            : "text-success",
                        )}
                      >
                        {formatSignedQuantity(movement.quantityDelta)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(movement.unitCost)}
                      </TableCell>
                      <TableCell className="max-w-64 text-muted-foreground">
                        {movement.note ?? messages.common.notAvailable}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}

            {cursor ? (
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={loadMore} disabled={loading}>
                  {loading ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" aria-hidden />
                      {messages.common.loading}
                    </>
                  ) : (
                    messages.common.loadMore
                  )}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
