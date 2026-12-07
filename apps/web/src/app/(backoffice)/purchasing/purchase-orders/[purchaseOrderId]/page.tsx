import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getPurchaseOrderDetail } from "@/server/services/purchase-orders";
import { listGoodsReceiptsPage } from "@/server/services/receiving";
import { ApiError } from "@/server/errors";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { CreatePayableDialog } from "@/components/purchasing/create-payable-dialog";
import { ReceiveDialog } from "@/components/purchasing/receive-dialog";
import { PurchaseOrderStatusBadge } from "@/components/purchasing/status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
export const metadata: Metadata = { title: messages.pages.purchaseOrderDetail };

type Params = Promise<{ purchaseOrderId: string }>;
type SearchParams = Promise<{ notice?: string; receiptCursor?: string }>;

const noticeByKey: Record<string, string> = {
  created: messages.purchasing.orders.detail.noticeCreated,
  received: messages.purchasing.orders.detail.noticeReceived,
};

function jakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function PurchaseOrderDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  const { purchaseOrderId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(purchaseOrderId).success) notFound();
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.orders.title}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  let order;
  try {
    order = await getPurchaseOrderDetail(context.actor, context.activeOutlet.id, purchaseOrderId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const receipts = await listGoodsReceiptsPage(context.actor, context.activeOutlet.id, order.id, {
    cursor: query.receiptCursor,
    limit: 20,
  });
  const notice = query.notice ? noticeByKey[query.notice] : undefined;
  const invoiceable = order.status === "partially_received" || order.status === "received";
  const receiptsHref = (cursor: string) =>
    `/purchasing/purchase-orders/${order.id}?receiptCursor=${encodeURIComponent(cursor)}`;
  const progressPercent =
    order.lineCount === 0 ? 0 : Math.round((order.receivedLineCount / order.lineCount) * 100);

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/purchasing/purchase-orders">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.purchasing.orders.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.purchasing.orders.detail.eyebrow}
          title={order.poNumber}
          description={`${order.supplier.name} · ${formatDate(order.orderDate)}`}
          actions={
            <>
              <PurchaseOrderStatusBadge status={order.status} />
              <ReceiveDialog purchaseOrder={order} />
              {invoiceable ? (
                <CreatePayableDialog purchaseOrder={order} today={jakartaDate()} />
              ) : null}
            </>
          }
        />
      </div>

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}

      <Alert variant="info">
        <span className="flex items-start gap-2">
          <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
          {messages.purchasing.orders.detail.immutable}
        </span>
      </Alert>

      {!invoiceable ? (
        <p className="text-xs text-muted-foreground">
          {messages.purchasing.orders.detail.payableNotAllowed}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.orders.detail.linesTitle}</CardTitle>
            <CardDescription>
              {messages.purchasing.common.progress
                .replace("{received}", String(order.receivedLineCount))
                .replace("{total}", String(order.lineCount))}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              role="progressbar"
              aria-label={messages.purchasing.orders.detail.progress}
              aria-valuemin={0}
              aria-valuemax={order.lineCount}
              aria-valuenow={order.receivedLineCount}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full bg-success" style={{ width: `${progressPercent}%` }} />
            </div>

            <Table aria-label={messages.purchasing.orders.detail.linesTitle}>
              <TableCaption>{messages.purchasing.orders.detail.linesTitle}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.purchasing.orders.detail.columnPart}</TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.columnOrdered}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.columnReceived}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.columnRemaining}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.columnUnitCost}
                  </TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.columnLineTotal}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell>
                      <p className="font-medium">{line.part.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {line.part.sku} · {line.part.unit}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(line.quantityOrdered)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(line.quantityReceived)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(line.remaining)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(line.unitCost)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(line.lineTotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between gap-4 border-t pt-3">
              <span className="text-sm font-medium">{messages.purchasing.orders.detail.total}</span>
              <span className="text-lg font-semibold tabular-nums">{formatMoney(order.total)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.orders.detail.eyebrow}</CardTitle>
            <CardDescription>{order.supplier.name}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.orders.detail.orderDate}
              </span>
              <span className="text-right">{formatDateTime(order.orderDate)}</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.orders.detail.createdBy}
              </span>
              <span className="text-right">{order.createdBy.name}</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.orders.detail.receiptsTitle}
              </span>
              <span className="text-right tabular-nums">{order.receiptCount}</span>
            </div>
            {order.lastReceivedAt ? (
              <div className="flex items-start justify-between gap-3">
                <span className="text-muted-foreground">
                  {messages.purchasing.orders.detail.receivedAt}
                </span>
                <span className="text-right">{formatDateTime(order.lastReceivedAt)}</span>
              </div>
            ) : null}
            {order.notes ? (
              <div className="rounded-lg border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {messages.purchasing.orders.detail.notes}
                </p>
                <p className="whitespace-pre-line">{order.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{messages.purchasing.orders.detail.receiptsTitle}</CardTitle>
          <CardDescription>{messages.purchasing.orders.detail.immutable}</CardDescription>
        </CardHeader>
        <CardContent>
          {receipts.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {messages.purchasing.orders.detail.receiptsEmpty}
            </p>
          ) : (
            <Table aria-label={messages.purchasing.orders.detail.receiptsTitle}>
              <TableCaption>{messages.purchasing.orders.detail.receiptsTitle}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.purchasing.orders.detail.receiptNumber}</TableHead>
                  <TableHead>{messages.purchasing.orders.detail.receivedAt}</TableHead>
                  <TableHead>{messages.purchasing.orders.detail.receivedBy}</TableHead>
                  <TableHead className="text-right">
                    {messages.purchasing.orders.detail.receiptLines}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.data.map((receipt) => (
                  <TableRow key={receipt.id}>
                    <TableCell className="font-medium tabular-nums">
                      {receipt.receiptNumber}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(receipt.receivedAt)}
                    </TableCell>
                    <TableCell>{receipt.receivedBy.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{receipt.lineCount}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {receipts.nextCursor ? (
            <div className="mt-4 flex justify-end">
              <Button asChild variant="outline">
                <Link href={receiptsHref(receipts.nextCursor)}>{messages.common.loadMore}</Link>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
