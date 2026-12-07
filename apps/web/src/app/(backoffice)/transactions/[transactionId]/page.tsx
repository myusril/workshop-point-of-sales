import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import {
  mechanicTransactionDetailSchema,
  transactionDetailSchema,
  uuidSchema,
  type MechanicTransactionDetail,
  type TransactionDetail,
} from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatQuantity,
} from "@/lib/format";
import { formatTaxRate } from "@/lib/display";
import { getTransactionDetail } from "@/server/services/transactions";
import { ApiError } from "@/server/errors";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { PaymentDialog } from "@/components/transactions/payment-dialog";
import {
  PaymentStatusBadge,
  TransactionStatusBadge,
} from "@/components/transactions/transaction-status-badge";
import { VoidDialog } from "@/components/transactions/void-dialog";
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
export const metadata: Metadata = { title: messages.pages.transactionDetail };

type Params = Promise<{ transactionId: string }>;
type SearchParams = Promise<{ notice?: string }>;

const financialRoles: Record<string, true> = { owner: true, admin: true, cashier: true };
const noticeByKey: Record<string, string> = {
  created: messages.transactions.detail.noticeCreated,
  payment: messages.transactions.detail.noticePayment,
  void: messages.transactions.detail.noticeVoid,
};

function MechanicDetail({ detail }: { detail: MechanicTransactionDetail }) {
  const vehicle = detail.vehicle;
  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.common.backToDashboard}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.transactions.detail.mechanicTitle}
          title={detail.invoiceNumber}
          description={[vehicle.plateNumber, vehicle.make, vehicle.model]
            .filter(Boolean)
            .join(" · ")}
          actions={<TransactionStatusBadge status={detail.status} />}
        />
      </div>

      <Alert variant="info">{messages.transactions.detail.mechanicDescription}</Alert>

      <Card>
        <CardHeader>
          <CardTitle>{messages.transactions.detail.mechanicTitle}</CardTitle>
          <CardDescription>
            {formatDateTime(detail.createdAt)}
            {detail.odometer !== null
              ? ` · ${formatNumber(detail.odometer)} ${messages.transactions.detail.odometerUnit}`
              : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {messages.transactions.detail.mechanicEmpty}
            </p>
          ) : (
            <Table>
              <TableCaption>{messages.transactions.detail.mechanicTitle}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.transactions.detail.description}</TableHead>
                  <TableHead className="text-right">
                    {messages.transactions.detail.quantity}
                  </TableHead>
                  <TableHead>{messages.transactions.detail.mechanic}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.description}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(item.quantity)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.mechanic?.name ?? messages.common.notAvailable}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FinancialDetail({
  detail,
  canVoid,
  canSeeSensitive,
  notice,
}: {
  detail: TransactionDetail;
  canVoid: boolean;
  canSeeSensitive: boolean;
  notice?: string;
}) {
  const voided = detail.status === "void";
  const canPay = !voided && Number(detail.balance) > 0;
  const taxLabel = `${messages.transactions.detail.tax} ${formatTaxRate(detail.taxRate)}%`;
  const pdfHref = `/api/v1/outlets/${detail.outletId}/transactions/${detail.id}/receipt.pdf`;

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/transactions">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.transactions.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.transactions.detail.invoice}
          title={detail.invoiceNumber}
          description={[detail.customer.name, detail.vehicle.plateNumber].join(" · ")}
          actions={
            <>
              {canPay ? <PaymentDialog transactionId={detail.id} balance={detail.balance} /> : null}
              {canVoid && !voided ? (
                <VoidDialog transactionId={detail.id} paidAmount={detail.paidAmount} />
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

      {voided ? (
        <Alert variant="error" title={messages.transactions.detail.voidInfoTitle}>
          {messages.transactions.detail.voidedBanner}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{messages.transactions.detail.itemsTitle}</CardTitle>
              <CardDescription>{messages.transactions.detail.itemsDescription}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Table>
                <TableCaption>{messages.transactions.detail.itemsCaption}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{messages.transactions.detail.description}</TableHead>
                    <TableHead className="text-right">
                      {messages.transactions.detail.quantity}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.transactions.detail.unitPrice}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.transactions.detail.discount}
                    </TableHead>
                    <TableHead className="text-right">
                      {messages.transactions.detail.lineTotal}
                    </TableHead>
                    <TableHead>{messages.transactions.detail.mechanic}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span className="block font-medium">
                          {item.part ? item.part.name : item.description}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {item.lineType === "part"
                            ? `${messages.transactions.detail.partSku} ${item.part?.sku ?? messages.common.notAvailable}`
                            : messages.transactions.create.lineTypeLabour}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatQuantity(item.quantity)}
                        {item.part ? ` ${item.part.unit}` : ""}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(item.unitPrice)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {item.discountAmount === "0.00" || item.discountAmount === "0"
                          ? messages.transactions.detail.noDiscount
                          : formatMoney(item.discountAmount)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatMoney(item.lineTotal)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.mechanic?.name ?? messages.common.notAvailable}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-xs text-muted-foreground">
                {messages.transactions.detail.immutableNotice}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{messages.transactions.detail.paymentsTitle}</CardTitle>
              <CardDescription>{messages.transactions.detail.paymentsDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              {detail.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {messages.transactions.detail.noPayments}
                </p>
              ) : (
                <Table>
                  <TableCaption>{messages.transactions.detail.paymentsCaption}</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{messages.transactions.detail.paymentMethod}</TableHead>
                      <TableHead className="text-right">
                        {messages.transactions.detail.paymentAmount}
                      </TableHead>
                      <TableHead>{messages.transactions.detail.paymentPaidAt}</TableHead>
                      <TableHead>{messages.transactions.detail.paymentReference}</TableHead>
                      <TableHead>{messages.transactions.list.status}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          <span className="font-medium">
                            {messages.transactions.paymentMethods[payment.method]}
                          </span>
                          {payment.method === "cash" && payment.tenderedAmount ? (
                            <span className="block text-xs text-muted-foreground tabular-nums">
                              {messages.transactions.detail.paymentTendered}{" "}
                              {formatMoney(payment.tenderedAmount)}
                              {payment.changeAmount
                                ? ` · ${messages.transactions.detail.paymentChange} ${formatMoney(payment.changeAmount)}`
                                : ""}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatMoney(payment.amount)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {formatDateTime(payment.paidAt)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {payment.reference ?? messages.common.notAvailable}
                        </TableCell>
                        <TableCell>
                          {payment.voidedAt ? (
                            <span className="text-xs text-muted-foreground">
                              {messages.transactions.detail.paymentVoided}
                              {payment.voidedBy
                                ? ` ${messages.transactions.detail.paymentVoidedBy.replace(
                                    "{name}",
                                    payment.voidedBy.name,
                                  )}`
                                : ""}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {messages.transactions.paymentStatus.paid}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {detail.notes ? (
            <Card>
              <CardHeader>
                <CardTitle>{messages.transactions.detail.notes}</CardTitle>
                <CardDescription>{messages.transactions.detail.notesHint}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">{detail.notes}</p>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{messages.transactions.detail.totalsTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <TransactionStatusBadge status={detail.status} />
                <PaymentStatusBadge status={detail.paymentStatus} voided={voided} />
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{messages.transactions.detail.subtotal}</dt>
                  <dd className="tabular-nums">{formatMoney(detail.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {messages.transactions.detail.discountTotal}
                  </dt>
                  <dd className="tabular-nums">{formatMoney(detail.discountAmount)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {taxLabel}{" "}
                    <span className="text-xs">
                      {detail.taxInclusive
                        ? messages.transactions.detail.taxInclusive
                        : messages.transactions.detail.taxExclusive}
                    </span>
                  </dt>
                  <dd className="tabular-nums">{formatMoney(detail.taxAmount)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                  <dt>{messages.transactions.detail.total}</dt>
                  <dd className="tabular-nums">{formatMoney(detail.total)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{messages.transactions.detail.paid}</dt>
                  <dd className="tabular-nums">{formatMoney(detail.paidAmount)}</dd>
                </div>
                <div className="flex justify-between gap-3 font-medium">
                  <dt>{messages.transactions.detail.balance}</dt>
                  <dd className="tabular-nums">
                    {voided
                      ? messages.transactions.detail.balanceCleared
                      : formatMoney(detail.balance)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{messages.transactions.detail.customer}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.detail.customer}
                </p>
                <p className="font-medium">{detail.customer.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.detail.vehicle}
                </p>
                <p className="font-medium tabular-nums">{detail.vehicle.plateNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {[detail.vehicle.make, detail.vehicle.model, detail.vehicle.color]
                    .filter(Boolean)
                    .join(" · ") || messages.common.notAvailable}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.detail.odometer}
                </p>
                <p className="font-medium tabular-nums">
                  {detail.odometer === null
                    ? messages.common.notAvailable
                    : `${formatNumber(detail.odometer)} ${messages.transactions.detail.odometerUnit}`}
                </p>
              </div>
              <div className="border-t pt-2 text-xs text-muted-foreground">
                <p>
                  {messages.transactions.detail.createdAt}: {formatDate(detail.createdAt)}
                </p>
                <p>
                  {messages.transactions.detail.createdBy}: {detail.createdBy.name}
                </p>
              </div>
            </CardContent>
          </Card>

          {voided ? (
            <Card>
              <CardHeader>
                <CardTitle>{messages.transactions.detail.voidInfoTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {detail.voidedAt ? (
                  <p className="text-muted-foreground">
                    {messages.transactions.detail.voidedAt}: {formatDateTime(detail.voidedAt)}
                  </p>
                ) : null}
                {detail.voidedBy ? (
                  <p className="text-muted-foreground">
                    {messages.transactions.detail.voidedBy}: {detail.voidedBy.name}
                  </p>
                ) : null}
                {canSeeSensitive && detail.voidReason ? (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {messages.transactions.detail.voidReason}
                    </p>
                    <p className="whitespace-pre-wrap">{detail.voidReason}</p>
                  </div>
                ) : null}
                {detail.refundMethod ? (
                  <p>
                    {messages.transactions.detail.refundMethod}:{" "}
                    <span className="font-medium">
                      {messages.transactions.paymentMethods[detail.refundMethod]}
                    </span>
                  </p>
                ) : null}
                {canSeeSensitive && detail.refundReference ? (
                  <p className="break-words">
                    {messages.transactions.detail.refundReference}:{" "}
                    <span className="font-medium">{detail.refundReference}</span>
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{messages.transactions.detail.receiptTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/transactions/${detail.id}/receipt?width=58`}>
                    <Printer className="size-4" aria-hidden />
                    {messages.transactions.detail.print58}
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/transactions/${detail.id}/receipt?width=80`}>
                    <Printer className="size-4" aria-hidden />
                    {messages.transactions.detail.print80}
                  </Link>
                </Button>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full">
                <a href={pdfHref} target="_blank" rel="noopener noreferrer">
                  <FileText className="size-4" aria-hidden />
                  {messages.transactions.detail.pdf}
                </a>
              </Button>
              {!canPay && !voided ? (
                <p className="text-xs text-muted-foreground">
                  {messages.transactions.payment.noBalance}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default async function TransactionDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { transactionId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(transactionId).success) notFound();

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.transactions.eyebrow}
          title={messages.transactions.title}
          description={messages.transactions.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  if (context.role !== "mechanic" && !financialRoles[context.role]) {
    return <AccessDenied />;
  }

  let detail: TransactionDetail | MechanicTransactionDetail;
  try {
    detail = await getTransactionDetail(context.actor, context.activeOutlet.id, transactionId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 403) return <AccessDenied />;
    throw error;
  }

  if (context.role === "mechanic") {
    const parsed = mechanicTransactionDetailSchema.safeParse(detail);
    if (!parsed.success) notFound();
    return <MechanicDetail detail={parsed.data} />;
  }

  const parsed = transactionDetailSchema.safeParse(detail);
  if (!parsed.success) notFound();
  const canVoid = context.role === "owner" || context.role === "admin";
  const notice = query.notice ? noticeByKey[query.notice] : undefined;

  return (
    <FinancialDetail
      detail={parsed.data}
      canVoid={canVoid}
      canSeeSensitive={canVoid}
      notice={notice}
    />
  );
}
