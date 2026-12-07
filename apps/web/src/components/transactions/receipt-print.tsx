import type { OutletDetail, PaymentMethod, TransactionDetail } from "@workshop/contracts";
import { formatDate, formatMoney, formatQuantity } from "@/lib/format";
import { formatTaxRate } from "@/lib/display";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

const methodLabels = messages.transactions.paymentMethods;

function timeOf(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function PaymentLine({
  method,
  amount,
  children,
  voided,
}: {
  method: PaymentMethod;
  amount: string;
  children?: React.ReactNode;
  voided?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex justify-between gap-2">
        <span className={cn(voided && "line-through")}>
          {methodLabels[method]}
          {voided ? ` · ${messages.transactions.receipt.voidLabel}` : ""}
        </span>
        <span className="tabular-nums">{formatMoney(amount)}</span>
      </div>
      {children}
    </div>
  );
}

export function ReceiptPrint({
  detail,
  outlet,
  width,
}: {
  detail: TransactionDetail;
  outlet: OutletDetail;
  width: "58" | "80";
}) {
  const voided = detail.status === "void";
  const taxLabel = `${messages.transactions.receipt.tax} ${formatTaxRate(detail.taxRate)}%`;

  return (
    <article aria-label={messages.transactions.receipt.previewLabel}>
      <Card
        data-print-root
        className={cn(
          "mx-auto gap-0 rounded-lg px-3 py-4 font-mono text-[11px] leading-snug",
          width === "58" ? "w-[58mm]" : "w-[80mm] text-xs",
        )}
      >
        <header className="space-y-1 border-b border-dashed pb-2 text-center">
          <p className="text-sm font-bold uppercase tracking-wide">{outlet.name}</p>
          {outlet.receiptHeader ? <p>{outlet.receiptHeader}</p> : null}
          <p className="uppercase tracking-[0.2em]">{messages.appName}</p>
        </header>

        {voided ? (
          <div className="border-2 border-black px-2 py-1 text-center text-base font-bold tracking-[0.3em]">
            {messages.transactions.receipt.voidLabel}
          </div>
        ) : null}

        <dl className="space-y-0.5">
          <div className="flex justify-between gap-2">
            <dt>{messages.transactions.receipt.invoice}</dt>
            <dd className="font-semibold">{detail.invoiceNumber}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{messages.transactions.receipt.date}</dt>
            <dd>
              {formatDate(detail.createdAt)} · {timeOf(detail.createdAt)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{messages.transactions.receipt.customer}</dt>
            <dd className="max-w-[65%] truncate text-right">{detail.customer.name}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{messages.transactions.receipt.vehicle}</dt>
            <dd className="max-w-[65%] text-right">
              {[detail.vehicle.plateNumber, detail.vehicle.make, detail.vehicle.model]
                .filter(Boolean)
                .join(" ")}
            </dd>
          </div>
          {detail.odometer !== null ? (
            <div className="flex justify-between gap-2">
              <dt>{messages.transactions.detail.odometer}</dt>
              <dd>
                {detail.odometer} {messages.transactions.receipt.odometerUnit}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="border-y border-dashed py-1">
          <div className="flex justify-between gap-2 font-semibold">
            <span>{messages.transactions.receipt.items}</span>
            <span>{messages.transactions.receipt.lineTotal}</span>
          </div>
          <ul className="mt-1 space-y-1">
            {detail.items.map((item) => (
              <li key={item.id}>
                <div className="flex justify-between gap-2">
                  <span className="min-w-0 break-words">
                    {item.part ? `${item.part.sku} · ${item.part.name}` : item.description}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatMoney(item.lineTotal)}</span>
                </div>
                <div className="flex justify-between gap-2 text-[10px]">
                  <span>
                    {formatQuantity(item.quantity)} × {formatMoney(item.unitPrice)}
                    {item.discountAmount !== "0.00" && item.discountAmount !== "0"
                      ? ` − ${formatMoney(item.discountAmount)}`
                      : ""}
                  </span>
                  {item.mechanic ? <span className="truncate">{item.mechanic.name}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <dl className="space-y-0.5">
          <div className="flex justify-between gap-2">
            <dt>{messages.transactions.receipt.subtotal}</dt>
            <dd className="tabular-nums">{formatMoney(detail.subtotal)}</dd>
          </div>
          {detail.discountAmount !== "0.00" && detail.discountAmount !== "0" ? (
            <div className="flex justify-between gap-2">
              <dt>{messages.transactions.receipt.discount}</dt>
              <dd className="tabular-nums">−{formatMoney(detail.discountAmount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-2">
            <dt>
              {taxLabel}
              {detail.taxInclusive ? ` · ${messages.transactions.receipt.taxInclusive}` : ""}
            </dt>
            <dd className="tabular-nums">{formatMoney(detail.taxAmount)}</dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-dashed pt-1 text-sm font-bold">
            <dt>{messages.transactions.receipt.total}</dt>
            <dd className="tabular-nums">{formatMoney(detail.total)}</dd>
          </div>
        </dl>

        {detail.payments.length > 0 ? (
          <div className="space-y-1 border-t border-dashed pt-1">
            <p className="font-semibold">{messages.transactions.receipt.payments}</p>
            {detail.payments.map((payment) => (
              <PaymentLine
                key={payment.id}
                method={payment.method}
                amount={payment.amount}
                voided={payment.voidedAt !== null}
              >
                {payment.method === "cash" && !payment.voidedAt ? (
                  <div className="space-y-0.5 pl-2 text-[10px]">
                    {payment.tenderedAmount ? (
                      <div className="flex justify-between gap-2">
                        <span>{messages.transactions.receipt.cashReceived}</span>
                        <span className="tabular-nums">{formatMoney(payment.tenderedAmount)}</span>
                      </div>
                    ) : null}
                    {payment.changeAmount ? (
                      <div className="flex justify-between gap-2">
                        <span>{messages.transactions.receipt.change}</span>
                        <span className="tabular-nums">{formatMoney(payment.changeAmount)}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </PaymentLine>
            ))}
          </div>
        ) : null}

        <div className="flex justify-between gap-2 border-t border-dashed pt-1 font-semibold">
          <span>{messages.transactions.receipt.balance}</span>
          <span className="tabular-nums">
            {voided ? messages.transactions.receipt.noBalance : formatMoney(detail.balance)}
          </span>
        </div>

        {voided && detail.refundMethod ? (
          <p className="text-[10px]">
            {messages.transactions.receipt.refund}: {methodLabels[detail.refundMethod]}
          </p>
        ) : null}

        <footer className="space-y-1 border-t border-dashed pt-2 text-center text-[10px]">
          {outlet.receiptFooter ? <p>{outlet.receiptFooter}</p> : null}
          <p>{messages.transactions.receipt.footerFallback}</p>
        </footer>
      </Card>
    </article>
  );
}
