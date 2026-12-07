import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building, Check, Plus, ReceiptText, ShieldCheck } from "lucide-react";
import { messages } from "@/lib/messages";
import { formatDate, formatMoney } from "@/lib/format";
import { formatTaxRate, formatToday } from "@/lib/display";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { listTransactionsPage } from "@/server/services/transactions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PaymentStatusBadge,
  TransactionStatusBadge,
} from "@/components/transactions/transaction-status-badge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.dashboardPageTitle };

export default async function DashboardPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { activeOutlet, outlets, roleLabel, user } = context;
  const canTransact =
    context.role === "owner" || context.role === "admin" || context.role === "cashier";
  const recent =
    activeOutlet && canTransact
      ? await listTransactionsPage(context.actor, activeOutlet.id, {
          limit: 5,
          status: "all",
          paymentStatus: "all",
        })
      : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-foreground">
            {messages.dashboard.eyebrow}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {messages.dashboard.title}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {activeOutlet
              ? `${messages.dashboard.subtitle} Outlet ${activeOutlet.name}.`
              : user.isOwner
                ? messages.dashboard.noOutletsOwner
                : messages.dashboard.noOutletsStaff}
          </p>
        </div>
        {canTransact ? (
          <Button asChild>
            <Link href="/transactions/new">
              <Plus className="size-4" aria-hidden />
              {messages.dashboard.quickTransactions}
            </Link>
          </Button>
        ) : null}
      </header>

      {activeOutlet ? (
        <>
          <section aria-label={messages.dashboard.contextLabel}>
            <Card className="gap-0 overflow-hidden">
              <dl className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Building className="size-3.5" aria-hidden />
                    {messages.dashboard.activeOutlet}
                  </dt>
                  <dd className="mt-1 truncate text-sm font-semibold">{activeOutlet.name}</dd>
                </div>
                <div className="p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {messages.dashboard.role}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">{roleLabel}</dd>
                </div>
                <div className="p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {messages.dashboard.localDate}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold tabular-nums">{formatToday()}</dd>
                </div>
              </dl>
            </Card>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-2">
              <CardHeader>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <CardTitle>{messages.dashboard.activityTitle}</CardTitle>
                    <CardDescription>{messages.dashboard.activityDescription}</CardDescription>
                  </div>
                  {canTransact ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href="/transactions">{messages.dashboard.viewAllTransactions}</Link>
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent>
                {recent && canTransact ? (
                  recent.data.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/30 px-6 py-10 text-center">
                      <span
                        className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
                        aria-hidden
                      >
                        <ReceiptText className="size-5" />
                      </span>
                      <p className="mt-4 text-sm font-semibold">{messages.dashboard.emptyTitle}</p>
                      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                        {messages.dashboard.emptyDescription}
                      </p>
                      <Button asChild className="mt-5">
                        <Link href="/transactions/new">
                          <Plus className="size-4" aria-hidden />
                          {messages.dashboard.quickTransactions}
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {recent.data.map((transaction) => (
                        <li key={transaction.id}>
                          <Link
                            href={`/transactions/${transaction.id}`}
                            className="flex flex-col gap-2 px-3 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {transaction.invoiceNumber}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {transaction.customer.name} ·{" "}
                                <span className="tabular-nums">
                                  {transaction.vehicle.plateNumber}
                                </span>
                                {` · ${formatDate(transaction.createdAt)}`}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                              <span className="text-sm font-semibold tabular-nums">
                                {formatMoney(transaction.total)}
                              </span>
                              <TransactionStatusBadge status={transaction.status} />
                              <PaymentStatusBadge
                                status={transaction.paymentStatus}
                                voided={transaction.status === "void"}
                              />
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/30 px-6 py-10 text-center">
                    <span
                      className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
                      aria-hidden
                    >
                      <ReceiptText className="size-5" />
                    </span>
                    <p className="mt-4 text-sm font-semibold">{messages.dashboard.emptyTitle}</p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                      {messages.dashboard.emptyDescription}
                    </p>
                    <p className="mt-4 text-xs text-muted-foreground">
                      {messages.dashboard.emptyHint}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{messages.dashboard.outletPanelTitle}</CardTitle>
                <CardDescription>{messages.dashboard.outletPanelDescription}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 border-b pb-4">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
                    aria-hidden
                  >
                    <Building className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{activeOutlet.name}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {activeOutlet.code}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{messages.dashboard.tax}</dt>
                    <dd className="font-medium tabular-nums">
                      {formatTaxRate(activeOutlet.taxRate)}% ·{" "}
                      {activeOutlet.taxInclusive
                        ? messages.dashboard.taxInclusive
                        : messages.dashboard.taxExclusive}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{messages.dashboard.status}</dt>
                    <dd className="flex items-center gap-1.5 font-medium">
                      <span className="size-1.5 rounded-full bg-success" aria-hidden />
                      {activeOutlet.isActive
                        ? messages.dashboard.active
                        : messages.dashboard.inactive}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{messages.dashboard.access}</dt>
                    <dd className="text-right font-medium">
                      {user.isOwner
                        ? messages.dashboard.ownerAccess
                        : messages.dashboard.assignedAccess}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>

          <section aria-label={messages.dashboard.foundationTitle}>
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-success" aria-hidden />
                <h2 className="text-sm font-semibold">{messages.dashboard.foundationTitle}</h2>
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                {Object.values(messages.dashboard.foundationItems).map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-success" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{messages.dashboard.noOutletsTitle}</CardTitle>
            <CardDescription>
              {user.isOwner ? messages.dashboard.noOutletsOwner : messages.dashboard.noOutletsStaff}
            </CardDescription>
          </CardHeader>
          {outlets.length === 0 && user.isOwner ? (
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {messages.settings.outlets.emptyDescription}
              </p>
            </CardContent>
          ) : null}
        </Card>
      )}
    </div>
  );
}
