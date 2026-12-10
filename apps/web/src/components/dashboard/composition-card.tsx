import Link from "next/link";
import type { RevenueLineTypeRow, RevenueMethodRow } from "@workshop/contracts";
import { formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { messages } from "@/lib/messages";
import { paymentMethodLabel, revenueLineTypeLabel } from "@/components/reports/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function share(amount: string, total: string): number {
  const numericAmount = Number(amount);
  const numericTotal = Number(total);
  if (!Number.isFinite(numericAmount) || !Number.isFinite(numericTotal) || numericTotal <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (numericAmount / numericTotal) * 100));
}

function ShareRow({
  label,
  amount,
  total,
  meta,
  tone,
}: {
  label: string;
  amount: string;
  total: string;
  meta: string;
  tone: "primary" | "accent";
}) {
  const percent = share(amount, total);
  return (
    <li className="flex min-w-0 flex-1 flex-col justify-center gap-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(amount)}</span>
      </div>
      <div className="flex items-center gap-2">
        <div aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={
              tone === "primary"
                ? "h-full rounded-full bg-primary"
                : "h-full rounded-full bg-accent-foreground"
            }
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="w-11 text-right text-xs tabular-nums text-muted-foreground">
          {percent.toLocaleString("id-ID", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })}
          %
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{meta}</p>
    </li>
  );
}

export function CompositionCard({
  methods,
  lineTypes,
  paymentTotal,
  lineTotal,
  href,
  className,
}: {
  methods: RevenueMethodRow[];
  lineTypes: RevenueLineTypeRow[];
  paymentTotal: string;
  lineTotal: string;
  href: string;
  className?: string;
}) {
  const activeMethods =
    Number(paymentTotal) > 0
      ? methods.filter((method) => method.paymentCount > 0 || Number(method.amount) > 0)
      : [];
  const activeLines =
    Number(lineTotal) > 0
      ? lineTypes.filter((line) => line.lineCount > 0 || Number(line.amount) > 0)
      : [];
  const hasMethods = activeMethods.length > 0;
  const hasLines = activeLines.length > 0;

  return (
    <Card data-slot="dashboard-composition" className={`h-full min-w-0 gap-0 ${className ?? ""}`}>
      <CardHeader className="border-b pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle>{messages.dashboard.composition.title}</CardTitle>
          <CardDescription>{messages.dashboard.composition.description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-4">
        {hasMethods || hasLines ? (
          <div className="flex flex-1 flex-col gap-4">
            {hasMethods ? (
              <section
                aria-labelledby="dashboard-methods-title"
                className="flex flex-1 flex-col gap-2.5"
              >
                <h4
                  id="dashboard-methods-title"
                  className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {messages.dashboard.composition.methods}
                </h4>
                <ul className="flex flex-1 flex-col gap-2.5">
                  {activeMethods.map((method) => (
                    <ShareRow
                      key={method.method}
                      label={paymentMethodLabel(method.method)}
                      amount={method.amount}
                      total={paymentTotal}
                      meta={messages.dashboard.composition.paymentCount.replace(
                        "{count}",
                        formatNumber(method.paymentCount),
                      )}
                      tone="primary"
                    />
                  ))}
                </ul>
              </section>
            ) : null}

            {hasLines ? (
              <section
                aria-labelledby="dashboard-lines-title"
                className="flex flex-1 flex-col gap-2.5"
              >
                <h4
                  id="dashboard-lines-title"
                  className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {messages.dashboard.composition.lines}
                </h4>
                <ul className="flex flex-1 flex-col gap-2.5">
                  {activeLines.map((line) => (
                    <ShareRow
                      key={line.lineType}
                      label={revenueLineTypeLabel(line.lineType)}
                      amount={line.amount}
                      total={lineTotal}
                      meta={`${messages.dashboard.composition.lineCount.replace(
                        "{count}",
                        formatNumber(line.lineCount),
                      )} · ${formatQuantity(line.quantity)}`}
                      tone="accent"
                    />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : (
          <p className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">
            {messages.dashboard.composition.empty}
          </p>
        )}

        <div className="mt-auto pt-4">
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link href={href}>{messages.dashboard.composition.open}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
