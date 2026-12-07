import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import {
  receiptWidthQuerySchema,
  transactionDetailSchema,
  uuidSchema,
  type ReceiptWidth,
} from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { getOutlet } from "@/server/services/outlets";
import { getTransactionDetail } from "@/server/services/transactions";
import { ApiError } from "@/server/errors";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PrintReceiptButton } from "@/components/transactions/receipt-actions";
import { ReceiptPrint } from "@/components/transactions/receipt-print";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.transactionReceipt };

type Params = Promise<{ transactionId: string }>;
type SearchParams = Promise<{ width?: string | string[] }>;

const financialRoles: Record<string, true> = { owner: true, admin: true, cashier: true };

export default async function TransactionReceiptPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!financialRoles[context.role]) return <AccessDenied />;

  const { transactionId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(transactionId).success) notFound();

  if (!context.activeOutlet) {
    return <NoOutlet description={messages.errors.outletMissing} />;
  }

  const rawWidth = Array.isArray(query.width) ? query.width[0] : query.width;
  const widthParsed = receiptWidthQuerySchema.safeParse({ width: rawWidth ?? "58" });
  const width: ReceiptWidth = widthParsed.success ? widthParsed.data.width : "58";

  let detail;
  try {
    detail = await getTransactionDetail(context.actor, context.activeOutlet.id, transactionId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 403) return <AccessDenied />;
    throw error;
  }
  if (!("payments" in detail)) return <AccessDenied />;

  const parsed = transactionDetailSchema.safeParse(detail);
  if (!parsed.success) notFound();

  const outlet = await getOutlet(context.actor, context.activeOutlet.id);
  const pdfHref = `/api/v1/outlets/${context.activeOutlet.id}/transactions/${transactionId}/receipt.pdf`;

  return (
    <div className="space-y-4">
      <style>{`@page { size: ${width}mm 297mm; margin: 3mm; }`}</style>

      <div data-print-hidden className="space-y-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={`/transactions/${transactionId}`}>
            <ArrowLeft className="size-4" aria-hidden />
            {messages.transactions.receipt.backToDetail}
          </Link>
        </Button>
        <Card className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">{messages.transactions.receipt.title}</p>
            <p className="text-xs text-muted-foreground">
              {messages.transactions.receipt.printHint}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {messages.transactions.receipt.widthLabel}
            </span>
            <Button asChild variant={width === "58" ? "default" : "outline"} size="sm">
              <Link href={`/transactions/${transactionId}/receipt?width=58`}>
                {messages.transactions.receipt.width58}
              </Link>
            </Button>
            <Button asChild variant={width === "80" ? "default" : "outline"} size="sm">
              <Link href={`/transactions/${transactionId}/receipt?width=80`}>
                {messages.transactions.receipt.width80}
              </Link>
            </Button>
            <PrintReceiptButton />
            <Button asChild variant="outline" size="sm">
              <a href={pdfHref} target="_blank" rel="noopener noreferrer">
                <FileText className="size-4" aria-hidden />
                {messages.transactions.receipt.pdf}
              </a>
            </Button>
          </div>
        </Card>
      </div>

      <div className="flex justify-center">
        <ReceiptPrint detail={parsed.data} outlet={outlet} width={width} />
      </div>
    </div>
  );
}
