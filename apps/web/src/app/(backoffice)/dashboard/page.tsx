import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  ClipboardList,
  Package,
  ReceiptText,
  Truck,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type {
  AgingBucketSummary,
  MechanicWorkloadSelfData,
  RevenueData,
  StockRow,
  TransactionListItem,
} from "@workshop/contracts";
import {
  formatMoney as formatMoneyDecimal,
  parseMoney,
  roundHalfUpDiv,
  type Actor,
} from "@workshop/domain";
import { messages } from "@/lib/messages";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { formatToday } from "@/lib/display";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { getAgingReport, jakartaToday } from "@/server/services/aging";
import { getDailySalesReport } from "@/server/services/reports/daily-sales";
import { getMechanicWorkloadReport } from "@/server/services/reports/mechanic-workload";
import { getRevenueReport } from "@/server/services/reports/revenue";
import { listStockPage } from "@/server/services/stock";
import { listTransactionsPage } from "@/server/services/transactions";
import { guardReport, loadReport } from "@/components/reports/guard";
import { ReportError } from "@/components/reports/report-controls";
import { SalesTrendChart, type TrendPoint } from "@/components/dashboard/trend-chart";
import { CompositionCard } from "@/components/dashboard/composition-card";
import { LowStockCard, PayablesAgingCard } from "@/components/dashboard/operational-cards";
import { RecentTransactionsCard } from "@/components/dashboard/recent-transactions-card";
import { MechanicWorkCard } from "@/components/dashboard/mechanic-work-card";
import { StatCard, StatGrid } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.dashboardPageTitle };

type DashboardStat = {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  href?: string;
};

type Loaded<T> = { ok: true; value: T } | { ok: false; code: string };

type PayablesSummary = {
  asOf: string;
  totalPayables: number;
  totalOutstanding: string;
  buckets: AgingBucketSummary[];
};
type LowStockSummary = { count: number; rows: StockRow[] };

const weekdayFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  timeZone: "UTC",
});
const dayFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  timeZone: "UTC",
});

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}

function lastSevenDates(today: string): string[] {
  return Array.from({ length: 7 }, (_, index) => shiftDate(today, index - 6));
}

function dayLabel(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  return `${weekdayFormatter.format(value)} ${dayFormatter.format(value)}`;
}

async function loadTrend(
  actor: Actor,
  outletId: string,
  dates: string[],
): Promise<Loaded<TrendPoint[]>> {
  const guard = await guardReport(actor, "daily-sales", outletId);
  if (!guard.ok) return guard;

  const results = await Promise.all(
    dates.map((date) =>
      loadReport(() =>
        getDailySalesReport(guard.scope, {
          outletId,
          from: date,
          to: date,
          includeVoid: false,
        }),
      ),
    ),
  );

  const points: TrendPoint[] = [];
  for (let index = 0; index < dates.length; index += 1) {
    const result = results[index];
    if (!result) return { ok: false, code: "REPORT_UNAVAILABLE" };
    if (!result.ok) return result;
    const date = dates[index] ?? "";
    points.push({
      date,
      label: dayLabel(date),
      revenue: result.value.totals.total,
      transactionCount: result.value.totals.transactionCount,
    });
  }
  return { ok: true, value: points };
}

async function loadComposition(
  actor: Actor,
  outletId: string,
  from: string,
  to: string,
): Promise<Loaded<RevenueData>> {
  const guard = await guardReport(actor, "revenue", outletId);
  if (!guard.ok) return guard;
  const result = await loadReport(() =>
    getRevenueReport(guard.scope, { outletId, from, to, includeVoid: false }),
  );
  return result;
}

async function loadPayables(actor: Actor, outletId: string): Promise<Loaded<PayablesSummary>> {
  const result = await loadReport(() =>
    getAgingReport(actor, outletId, { limit: 1, bucket: "all" }),
  );
  return result.ok ? { ok: true, value: result.value.data } : result;
}

async function loadLowStock(actor: Actor, outletId: string): Promise<Loaded<LowStockSummary>> {
  return loadReport(async () => {
    let count = 0;
    const rows: StockRow[] = [];
    let cursor: string | undefined;
    do {
      const page = await listStockPage(actor, outletId, {
        limit: 100,
        cursor,
        lowStock: true,
      });
      count += page.data.length;
      if (rows.length < 5) rows.push(...page.data.slice(0, 5 - rows.length));
      cursor = page.nextCursor;
    } while (cursor);
    return { count, rows };
  });
}

async function loadRecent(actor: Actor, outletId: string): Promise<Loaded<TransactionListItem[]>> {
  const result = await loadReport(() =>
    listTransactionsPage(actor, outletId, {
      limit: 5,
      status: "all",
      paymentStatus: "all",
    }),
  );
  return result.ok ? { ok: true, value: result.value.data } : result;
}

async function loadTodayMechanicWork(
  actor: Actor,
  outletId: string,
  today: string,
): Promise<Loaded<MechanicWorkloadSelfData>> {
  const guard = await guardReport(actor, "mechanic-workload", outletId);
  if (!guard.ok) return guard;
  const result = await loadReport(() =>
    getMechanicWorkloadReport(actor, guard.scope, {
      outletId,
      from: today,
      to: today,
      includeVoid: false,
      limit: 10,
    }),
  );
  if (!result.ok) return result;
  if (result.value.data.mode !== "self") {
    return { ok: false, code: "REPORT_FORBIDDEN" };
  }
  return { ok: true, value: result.value.data };
}

function averageTicket(total: string, transactionCount: number): string | null {
  if (transactionCount <= 0) return null;
  return formatMoney(
    formatMoneyDecimal(roundHalfUpDiv(parseMoney(total), BigInt(transactionCount))),
  );
}

function SectionErrorCard({
  title,
  code,
  className,
}: {
  title: string;
  code: string;
  className?: string;
}) {
  return (
    <Card className={`h-full min-w-0 gap-0 ${className ?? ""}`}>
      <CardHeader className="border-b pb-4">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-4">
        <div className="flex flex-1 items-center">
          <ReportError code={code} retryHref="/dashboard" />
        </div>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { activeOutlet, outlets, user } = context;
  const canTransact =
    context.role === "owner" || context.role === "admin" || context.role === "cashier";
  const isAdminScope = context.role === "owner" || context.role === "admin";
  const canViewComposition = isAdminScope;
  const canViewPayables = isAdminScope;
  const canViewLowStock = context.canReadStock;
  const isMechanic = context.role === "mechanic";
  const today = jakartaToday();
  const periodFrom = shiftDate(today, -6);
  const periodTo = today;
  const dates = lastSevenDates(today);

  const [trend, composition, payables, lowStock, recent, mechanicWork] = await Promise.all([
    activeOutlet && canTransact ? loadTrend(context.actor, activeOutlet.id, dates) : null,
    activeOutlet && canViewComposition
      ? loadComposition(context.actor, activeOutlet.id, periodFrom, periodTo)
      : null,
    activeOutlet && canViewPayables ? loadPayables(context.actor, activeOutlet.id) : null,
    activeOutlet && canViewLowStock ? loadLowStock(context.actor, activeOutlet.id) : null,
    activeOutlet && canTransact ? loadRecent(context.actor, activeOutlet.id) : null,
    activeOutlet && isMechanic
      ? loadTodayMechanicWork(context.actor, activeOutlet.id, today)
      : null,
  ]);

  const trendPoints = trend?.ok ? trend.value : [];
  const trendTotalCents = trendPoints.reduce(
    (total, point) => total + parseMoney(point.revenue),
    0n,
  );
  const trendTotalRevenue = formatMoney(formatMoneyDecimal(trendTotalCents));
  const trendTotalTransactions = trendPoints.reduce(
    (total, point) => total + point.transactionCount,
    0,
  );
  const todaySales = trend?.ok ? trend.value.at(-1) : null;

  const stats: DashboardStat[] = [];
  if (todaySales) {
    const transactionCount = todaySales.transactionCount;
    const average = averageTicket(todaySales.revenue, transactionCount);
    stats.push(
      {
        label: messages.dashboard.stats.revenue,
        value: formatMoney(todaySales.revenue),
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
    const summary = payables?.ok ? payables.value : null;
    stats.push({
      label: messages.dashboard.stats.payables,
      value: summary ? formatMoney(summary.totalOutstanding) : messages.common.notAvailable,
      hint: !summary
        ? messages.dashboard.stats.unavailableHint
        : summary.totalPayables === 0
          ? messages.dashboard.stats.payablesEmptyHint
          : messages.dashboard.stats.payablesHint.replace(
              "{count}",
              formatNumber(summary.totalPayables),
            ),
      icon: Truck,
      href: "/purchasing/payables",
    });
  } else if (context.role === "cashier") {
    const summary = lowStock?.ok ? lowStock.value : null;
    stats.push({
      label: messages.dashboard.stats.lowStock,
      value: summary ? formatNumber(summary.count) : messages.common.notAvailable,
      hint:
        summary === null
          ? messages.dashboard.stats.unavailableHint
          : summary.count === 0
            ? messages.dashboard.stats.lowStockEmptyHint
            : messages.dashboard.stats.lowStockHint,
      icon: Package,
      href: "/inventory?view=stok&lowStock=true",
    });
  }

  if (mechanicWork?.ok) {
    stats.push(
      {
        label: messages.dashboard.stats.mechanicLines,
        value: formatNumber(mechanicWork.value.summary.lineCount),
        hint:
          mechanicWork.value.summary.lineCount === 0
            ? messages.dashboard.stats.mechanicLinesEmptyHint
            : messages.dashboard.stats.mechanicLinesHint,
        icon: Wrench,
        href: `/reports/mechanic-workload?from=${today}&to=${today}`,
      },
      {
        label: messages.dashboard.stats.mechanicQuantity,
        value: mechanicWork.value.summary.quantity,
        hint: messages.dashboard.stats.mechanicQuantityHint,
        icon: ClipboardList,
      },
    );
  }

  const trendSpan = canViewComposition
    ? "md:col-span-2 xl:col-span-2"
    : "md:col-span-2 xl:col-span-3";
  const compositionSpan = "md:col-span-2 xl:col-span-1";
  const agingSpan = "md:col-span-1 xl:col-span-1";
  const recentSpan = canViewPayables
    ? "md:col-span-1 xl:col-span-2"
    : "md:col-span-2 xl:col-span-3";

  const summaryCards = (
    <>
      {trend ? (
        <Card
          data-slot="dashboard-trend"
          className={`flex h-full min-w-0 flex-col gap-0 ${trendSpan}`}
        >
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <CardTitle>{messages.dashboard.trend.title}</CardTitle>
                <CardDescription>
                  {formatDate(periodFrom)} – {formatDate(periodTo)}
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm" className="shrink-0">
                <Link href={`/reports/daily-sales?from=${periodFrom}&to=${periodTo}`}>
                  {messages.dashboard.trend.open}
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col pt-4">
            {!trend.ok ? (
              <div className="flex flex-1 items-center">
                <ReportError code={trend.code} retryHref="/dashboard" />
              </div>
            ) : trendTotalTransactions === 0 && trendTotalCents === 0n ? (
              <p className="flex flex-1 items-center justify-center rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                {messages.dashboard.trend.empty}
              </p>
            ) : (
              <SalesTrendChart
                points={trend.value}
                totalRevenue={trendTotalRevenue}
                totalTransactions={trendTotalTransactions}
              />
            )}
          </CardContent>
        </Card>
      ) : null}

      {canViewComposition ? (
        composition?.ok ? (
          <CompositionCard
            methods={composition.value.totals.methods}
            lineTypes={composition.value.totals.lineTypes}
            paymentTotal={composition.value.totals.paymentTotal}
            lineTotal={composition.value.totals.lineTotal}
            href={`/reports/revenue?from=${periodFrom}&to=${periodTo}`}
            className={compositionSpan}
          />
        ) : (
          <SectionErrorCard
            title={messages.dashboard.composition.title}
            code={composition?.code ?? "REPORT_UNAVAILABLE"}
            className={compositionSpan}
          />
        )
      ) : null}

      {canViewPayables ? (
        payables?.ok ? (
          <PayablesAgingCard
            totalOutstanding={payables.value.totalOutstanding}
            totalPayables={payables.value.totalPayables}
            buckets={payables.value.buckets}
            asOf={payables.value.asOf}
            href="/purchasing/aging"
            className={agingSpan}
          />
        ) : (
          <SectionErrorCard
            title={messages.dashboard.payables.title}
            code={payables?.code ?? "REPORT_UNAVAILABLE"}
            className={agingSpan}
          />
        )
      ) : null}

      {canTransact ? (
        recent?.ok ? (
          <RecentTransactionsCard
            transactions={recent.value}
            href="/transactions"
            className={recentSpan}
          />
        ) : (
          <SectionErrorCard
            title={messages.dashboard.activityTitle}
            code={recent?.code ?? "REPORT_UNAVAILABLE"}
            className={recentSpan}
          />
        )
      ) : null}

      {canViewLowStock ? (
        lowStock?.ok ? (
          <LowStockCard
            count={lowStock.value.count}
            rows={lowStock.value.rows}
            href="/inventory?view=stok&lowStock=true"
            className="md:col-span-2 xl:col-span-3"
          />
        ) : (
          <SectionErrorCard
            title={messages.dashboard.lowStock.title}
            code={lowStock?.code ?? "REPORT_UNAVAILABLE"}
            className="md:col-span-2 xl:col-span-3"
          />
        )
      ) : null}

      {isMechanic ? (
        mechanicWork?.ok ? (
          <MechanicWorkCard
            report={mechanicWork.value}
            href={`/reports/mechanic-workload?from=${today}&to=${today}`}
            className="md:col-span-2 xl:col-span-3"
          />
        ) : (
          <SectionErrorCard
            title={messages.dashboard.mechanicWork.title}
            code={mechanicWork?.code ?? "REPORT_UNAVAILABLE"}
            className="md:col-span-2 xl:col-span-3"
          />
        )
      ) : null}
    </>
  );

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex min-w-0 flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {messages.dashboard.title}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {messages.dashboard.description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            <span className="font-medium text-foreground">{messages.dashboard.periodToday}</span>
            <span className="tabular-nums">{formatToday()}</span>
          </span>
          <span className="rounded-md border bg-card px-2.5 py-1.5">
            {messages.dashboard.periodLastSeven}
          </span>
        </div>
      </header>

      {activeOutlet ? (
        <>
          {stats.length > 0 ? (
            <section aria-labelledby="dashboard-stats-title" className="space-y-3">
              <div className="space-y-1">
                <h2 id="dashboard-stats-title" className="text-base font-semibold">
                  {messages.dashboard.stats.title}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {messages.dashboard.stats.description}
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

          <div
            data-slot="dashboard-performance-grid"
            className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-3"
          >
            {summaryCards}
          </div>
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
