import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Building,
  Check,
  ClipboardList,
  Package,
  Plus,
  ReceiptText,
  ShieldCheck,
  Truck,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  formatMoney as formatMoneyDecimal,
  parseMoney,
  roundHalfUpDiv,
  type Actor,
} from "@workshop/domain";
import { messages } from "@/lib/messages";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { formatTaxRate, formatToday } from "@/lib/display";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { getAgingReport, jakartaToday } from "@/server/services/aging";
import { getDailySalesReport } from "@/server/services/reports/daily-sales";
import { getMechanicWorkloadReport } from "@/server/services/reports/mechanic-workload";
import { listStockPage } from "@/server/services/stock";
import { listTransactionsPage } from "@/server/services/transactions";
import { guardReport, loadReport } from "@/components/reports/guard";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PaymentStatusBadge,
  TransactionStatusBadge,
} from "@/components/transactions/transaction-status-badge";
import { DashboardBanner } from "@/components/dashboard-banner";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.dashboardPageTitle };

type DashboardStat = {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  href?: string;
};

async function loadTodaySales(actor: Actor, outletId: string, today: string) {
  const guard = await guardReport(actor, "daily-sales", outletId);
  if (!guard.ok) return null;
  const result = await loadReport(() =>
    getDailySalesReport(guard.scope, {
      outletId,
      from: today,
      to: today,
      includeVoid: false,
    }),
  );
  return result.ok ? result.value : null;
}

async function loadOutstandingPayables(actor: Actor, outletId: string) {
  try {
    const report = await getAgingReport(actor, outletId, { limit: 1, bucket: "all" });
    return {
      outstanding: report.data.totalOutstanding,
      payableCount: report.data.totalPayables,
    };
  } catch {
    return null;
  }
}

async function countLowStockParts(actor: Actor, outletId: string): Promise<number | null> {
  try {
    let count = 0;
    let cursor: string | undefined;
    do {
      const page = await listStockPage(actor, outletId, {
        limit: 100,
        cursor,
        lowStock: true,
      });
      count += page.data.length;
      cursor = page.nextCursor;
    } while (cursor);
    return count;
  } catch {
    return null;
  }
}

async function loadTodayMechanicWork(actor: Actor, outletId: string, today: string) {
  const guard = await guardReport(actor, "mechanic-workload", outletId);
  if (!guard.ok) return null;
  const result = await loadReport(() =>
    getMechanicWorkloadReport(actor, guard.scope, {
      outletId,
      from: today,
      to: today,
      includeVoid: false,
      limit: 1,
    }),
  );
  if (!result.ok || result.value.data.mode !== "self") return null;
  return result.value.data.summary;
}

function averageTicket(total: string, transactionCount: number): string | null {
  if (transactionCount <= 0) return null;
  return formatMoney(
    formatMoneyDecimal(roundHalfUpDiv(parseMoney(total), BigInt(transactionCount))),
  );
}

export default async function DashboardPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { activeOutlet, outlets, roleLabel, user } = context;
  const canTransact =
    context.role === "owner" || context.role === "admin" || context.role === "cashier";
  const canViewReports = context.role !== "staff";
  const canViewFinancialStats = canTransact;
  const isAdminScope = context.role === "owner" || context.role === "admin";
  const today = jakartaToday();

  const [recent, todaySales, payables, lowStockCount, mechanicWork] = await Promise.all([
    activeOutlet && canTransact
      ? listTransactionsPage(context.actor, activeOutlet.id, {
          limit: 5,
          status: "all",
          paymentStatus: "all",
        })
      : null,
    activeOutlet && canViewFinancialStats
      ? loadTodaySales(context.actor, activeOutlet.id, today)
      : null,
    activeOutlet && isAdminScope ? loadOutstandingPayables(context.actor, activeOutlet.id) : null,
    activeOutlet && context.role === "cashier"
      ? countLowStockParts(context.actor, activeOutlet.id)
      : null,
    activeOutlet && context.role === "mechanic"
      ? loadTodayMechanicWork(context.actor, activeOutlet.id, today)
      : null,
  ]);

  const stats: DashboardStat[] = [];
  if (todaySales) {
    const transactionCount = todaySales.totals.transactionCount;
    const average = averageTicket(todaySales.totals.total, transactionCount);
    stats.push(
      {
        label: messages.dashboard.stats.revenue,
        value: formatMoney(todaySales.totals.total),
        hint:
          transactionCount === 0
            ? messages.dashboard.stats.revenueEmptyHint
            : messages.dashboard.stats.revenueHint,
        icon: Wallet,
        href: `/reports/daily-sales?from=${today}&to=${today}`,
      },
      {
        label: messages.dashboard.stats.transactions,
        value: formatNumber(transactionCount),
        hint:
          transactionCount === 0
            ? messages.dashboard.stats.transactionsEmptyHint
            : messages.dashboard.stats.transactionsHint,
        icon: ReceiptText,
        href: "/transactions",
      },
      {
        label: messages.dashboard.stats.averageTicket,
        value: average ?? messages.common.notAvailable,
        hint:
          average === null
            ? messages.dashboard.stats.averageEmptyHint
            : messages.dashboard.stats.averageHint,
        icon: ClipboardList,
      },
    );
  }

  if (isAdminScope) {
    stats.push({
      label: messages.dashboard.stats.payables,
      value: payables ? formatMoney(payables.outstanding) : messages.common.notAvailable,
      hint: !payables
        ? messages.dashboard.stats.unavailableHint
        : payables.payableCount === 0
          ? messages.dashboard.stats.payablesEmptyHint
          : messages.dashboard.stats.payablesHint.replace(
              "{count}",
              formatNumber(payables.payableCount),
            ),
      icon: Truck,
      href: "/purchasing/payables",
    });
  } else if (context.role === "cashier") {
    stats.push({
      label: messages.dashboard.stats.lowStock,
      value: lowStockCount === null ? messages.common.notAvailable : formatNumber(lowStockCount),
      hint:
        lowStockCount === null
          ? messages.dashboard.stats.unavailableHint
          : lowStockCount === 0
            ? messages.dashboard.stats.lowStockEmptyHint
            : messages.dashboard.stats.lowStockHint,
      icon: Package,
      href: "/inventory?view=stok",
    });
  }

  if (mechanicWork) {
    stats.push(
      {
        label: messages.dashboard.stats.mechanicLines,
        value: formatNumber(mechanicWork.lineCount),
        hint:
          mechanicWork.lineCount === 0
            ? messages.dashboard.stats.mechanicLinesEmptyHint
            : messages.dashboard.stats.mechanicLinesHint,
        icon: Wrench,
        href: `/reports/mechanic-workload?from=${today}&to=${today}`,
      },
      {
        label: messages.dashboard.stats.mechanicQuantity,
        value: mechanicWork.quantity,
        hint: messages.dashboard.stats.mechanicQuantityHint,
        icon: ClipboardList,
      },
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <h1 className="sr-only">{messages.dashboard.title}</h1>

      <DashboardBanner
        name={user.name}
        outletName={activeOutlet?.name ?? null}
        canTransact={canTransact}
        canViewReports={canViewReports}
        isOwner={user.isOwner}
      />

      {activeOutlet ? (
        <>
          {stats.length > 0 ? (
            <section aria-labelledby="dashboard-stats-title" className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <div className="space-y-1">
                  <h2 id="dashboard-stats-title" className="text-base font-semibold">
                    {messages.dashboard.stats.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {messages.dashboard.stats.description}
                  </p>
                </div>
                <p className="text-xs font-medium text-muted-foreground">
                  {messages.dashboard.stats.todayLabel}:{" "}
                  <span className="tabular-nums">{formatToday()}</span>
                </p>
              </div>
              <StatGrid className="grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map((stat) => (
                  <StatCard
                    key={stat.label}
                    label={stat.label}
                    value={stat.value}
                    hint={stat.hint}
                    icon={stat.icon}
                    href={stat.href}
                  />
                ))}
              </StatGrid>
            </section>
          ) : null}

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

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2">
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
                        <Link href="/pos">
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
