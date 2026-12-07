import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { ArrowLeft, HandCoins } from "lucide-react";
import { parseMoney } from "@workshop/domain";
import { uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getSupplierInvoiceDetail } from "@/server/services/supplier-invoices";
import { listSupplierPaymentsPage } from "@/server/services/supplier-payments";
import { ApiError } from "@/server/errors";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { SupplierPaymentDialog } from "@/components/purchasing/payment-dialog";
import {
  AgingBucketBadge,
  daysOverdueLabel,
  PayableStatusBadge,
} from "@/components/purchasing/status";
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
export const metadata: Metadata = { title: messages.pages.payableDetail };

type Params = Promise<{ supplierInvoiceId: string }>;
type SearchParams = Promise<{ notice?: string; paymentCursor?: string }>;

const noticeByKey: Record<string, string> = {
  created: messages.purchasing.payables.detail.noticeCreated,
  payment: messages.purchasing.payables.detail.noticePayment,
};

export default async function PayableDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  const { supplierInvoiceId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(supplierInvoiceId).success) notFound();
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.payables.title}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  let payable;
  try {
    payable = await getSupplierInvoiceDetail(
      context.actor,
      context.activeOutlet.id,
      supplierInvoiceId,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const payments = await listSupplierPaymentsPage(
    context.actor,
    context.activeOutlet.id,
    payable.id,
    { cursor: query.paymentCursor, limit: 20 },
  );
  const notice = query.notice ? noticeByKey[query.notice] : undefined;
  const outstanding = parseMoney(payable.outstanding);
  const canPay = outstanding > 0n && payable.status !== "paid" && payable.status !== "void";

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/purchasing/payables">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.purchasing.payables.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.purchasing.payables.detail.eyebrow}
          title={payable.invoiceNumber}
          description={`${payable.supplier.name} · ${payable.purchaseOrder.poNumber}`}
          actions={
            <>
              <PayableStatusBadge status={payable.status} />
              {canPay ? (
                <SupplierPaymentDialog
                  supplierInvoiceId={payable.id}
                  invoiceNumber={payable.invoiceNumber}
                  outstanding={payable.outstanding}
                  idempotencyKey={randomUUID()}
                />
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

      {payable.status === "paid" ? (
        <Alert variant="success">{messages.purchasing.payables.detail.paidNotice}</Alert>
      ) : null}
      {outstanding <= 0n && payable.status !== "paid" ? (
        <Alert variant="info">{messages.purchasing.payables.detail.noOutstanding}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>{messages.purchasing.payables.detail.total}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatMoney(payable.total)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{messages.purchasing.payables.detail.paid}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatMoney(payable.paidAmount)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{messages.purchasing.payables.detail.outstanding}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatMoney(payable.outstanding)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.payables.detail.eyebrow}</CardTitle>
            <CardDescription>
              {messages.purchasing.payables.detail.createdBy}: {payable.createdBy.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.supplier}
              </span>
              <span className="text-right">{payable.supplier.name}</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.order}
              </span>
              <Link
                href={`/purchasing/purchase-orders/${payable.purchaseOrder.id}`}
                className="text-right tabular-nums underline-offset-4 hover:underline"
              >
                {payable.purchaseOrder.poNumber}
              </Link>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.issued}
              </span>
              <span className="text-right">{formatDate(payable.issuedAt)}</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.due}
              </span>
              <span className="text-right">{formatDate(payable.dueDate)}</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.aging}
              </span>
              <span className="flex flex-wrap items-center justify-end gap-2 text-right">
                <AgingBucketBadge bucket={payable.bucket} />
                <span>{daysOverdueLabel(payable.daysOverdue)}</span>
              </span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.lastPayment}
              </span>
              <span className="text-right">
                {payable.lastPaymentAt ? formatDateTime(payable.lastPaymentAt) : "—"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground">
                {messages.purchasing.payables.detail.createdAt}
              </span>
              <span className="text-right">{formatDateTime(payable.createdAt)}</span>
            </div>
            {payable.notes ? (
              <div className="rounded-lg border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {messages.purchasing.payables.detail.notes}
                </p>
                <p className="whitespace-pre-line">{payable.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.payables.detail.paymentsTitle}</CardTitle>
            <CardDescription>
              {messages.purchasing.payables.detail.status}:{" "}
              {messages.purchasing.payableStatus[payable.status]}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {payments.data.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <HandCoins className="size-4" aria-hidden />
                {messages.purchasing.payables.detail.paymentsEmpty}
              </p>
            ) : (
              <Table aria-label={messages.purchasing.payables.detail.paymentsTitle}>
                <TableCaption>{messages.purchasing.payables.detail.paymentsTitle}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{messages.purchasing.payables.detail.paymentDate}</TableHead>
                    <TableHead>{messages.purchasing.payables.detail.paymentMethod}</TableHead>
                    <TableHead className="text-right">
                      {messages.purchasing.payables.detail.paymentAmount}
                    </TableHead>
                    <TableHead>{messages.purchasing.payables.detail.paymentReference}</TableHead>
                    <TableHead>{messages.purchasing.payables.detail.paymentActor}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.data.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDateTime(payment.paidAt)}
                      </TableCell>
                      <TableCell>
                        {messages.transactions.paymentMethods[payment.method]}
                        {payment.voidedAt ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            ({messages.purchasing.payables.detail.voided})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(payment.amount)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {payment.reference ?? "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {payment.createdBy.name}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {payments.nextCursor ? (
              <div className="mt-4 flex justify-end">
                <Button asChild variant="outline">
                  <Link
                    href={`/purchasing/payables/${payable.id}?paymentCursor=${encodeURIComponent(
                      payments.nextCursor,
                    )}`}
                  >
                    {messages.common.loadMore}
                  </Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
