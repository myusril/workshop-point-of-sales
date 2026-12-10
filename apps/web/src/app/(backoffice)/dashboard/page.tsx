import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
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
import { formatMoney, formatNumber, formatQuantity } from "@/lib/format";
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
import { ActivityCard } from "@/components/dashboard/activity-card";
import {
  AttentionRail,
  payablesAttentionItem,
  stockAttentionItem,
  type AttentionItem,
} from "@/components/dashboard/attention-rail";
import { MechanicWorkCard } from "@/components/dashboard/mechanic-work-card";
import { MoneyFlowCard } from "@/components/dashboard/money-flow-card";
import { LowStockCard, PayablesAgingCard } from "@/components/dashboard/operational-cards";
import { TodayHero } from "@/components/dashboard/today-hero";
import type { TrendPoint } from "@/components/dashboard/trend-chart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.dashboardPageTitle };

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
    <Card
      className={`min-w-0 gap-0 border bg-paper py-0 text-paper-foreground shadow-none ${className ?? ""}`}
    >
      <div className="border-b px-5 py-4">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      </div>
      <div className="px-5 py-4">
        <ReportError code={code} retryHref="/dashboard" />
      </div>
    </Card>
  );
}

function MechanicTodayHero({
  report,
  href,
  outletName,
}: {
  report: MechanicWorkloadSelfData;
  href: string;
  outletName: string;
}) {
  return (
    <Card
      data-slot="dashboard-mechanic-today"
      className="min-w-0 gap-0 border-panel bg-panel py-0 text-panel-foreground shadow-none md:col-span-2 xl:col-span-12"
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div className="min-w-0">
          <span className="block h-0.5 w-8 bg-primary" aria-hidden />
          <p className="mt-3 text-sm font-medium text-panel-muted">
            {messages.dashboard.mechanicToday.title}
          </p>
          <p className="mt-1 flex items-baseline gap-3 text-[2.75rem] leading-none font-semibold tracking-tight tabular-nums sm:text-5xl">
            {formatNumber(report.summary.lineCount)}
            <span className="text-base font-medium text-panel-muted">
              {messages.dashboard.mechanicToday.lineUnit}
            </span>
          </p>
          <p className="mt-3 text-sm text-panel-muted tabular-nums">
            {messages.dashboard.mechanicToday.quantity.replace(
              "{quantity}",
              formatQuantity(report.summary.quantity),
            )}
            {` · ${outletName}`}
          </p>
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-panel-foreground"
        >
          {messages.dashboard.mechanicToday.open}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}

export default async function DashboardPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { activeOutlet, user } = context;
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
  const dailyReportHref = `/reports/daily-sales?from=${today}&to=${today}`;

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
  const weekRevenue = formatMoney(formatMoneyDecimal(trendTotalCents));
  const weekTransactions = trendPoints.reduce((total, point) => total + point.transactionCount, 0);
  const todaySales = trend?.ok ? trend.value.at(-1) : null;
  const transactionCount = todaySales?.transactionCount ?? 0;
  const average = todaySales ? averageTicket(todaySales.revenue, transactionCount) : null;

  const attention: AttentionItem[] = [];
  if (isAdminScope && lowStock?.ok && lowStock.value.count > 0) {
    attention.push(stockAttentionItem(lowStock.value.count));
  }
  if (isAdminScope && payables?.ok) {
    const overdue = payables.value.buckets.filter((bucket) => bucket.bucket !== "current");
    const overdueCount = overdue.reduce((total, bucket) => total + bucket.payableCount, 0);
    const overdueOutstanding = overdue.reduce(
      (total, bucket) => total + parseMoney(bucket.outstanding),
      0n,
    );
    if (overdueCount > 0) {
      attention.push(payablesAttentionItem(overdueCount, formatMoneyDecimal(overdueOutstanding)));
    }
  }
  if (!isAdminScope && canViewLowStock && lowStock?.ok && lowStock.value.count > 0) {
    attention.push(stockAttentionItem(lowStock.value.count));
  }

  const compositionValue = composition?.ok ? composition.value : null;

  const ledgerGrid = (
    <div data-slot="dashboard-ledger" className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-12">
      <TodayHero
        revenue={todaySales ? formatMoney(todaySales.revenue) : messages.common.notAvailable}
        transactionCount={transactionCount}
        average={average}
        points={trendPoints}
        weekRevenue={weekRevenue}
        weekTransactions={weekTransactions}
        reportHref={dailyReportHref}
        unavailable={trend !== null && !trend.ok}
        className="xl:col-start-1 xl:row-start-1"
      />

      <AttentionRail
        items={attention}
        className="md:col-span-2 xl:col-span-4 xl:col-start-9 xl:row-start-1"
      />

      {trend !== null && !trend.ok ? (
        <SectionErrorCard
          title={messages.dashboard.money.title}
          code={trend.code}
          className="md:col-span-2 xl:col-span-8 xl:col-start-1 xl:row-start-2"
        />
      ) : (
        <MoneyFlowCard
          points={trendPoints}
          totalRevenue={weekRevenue}
          totalTransactions={weekTransactions}
          methods={compositionValue?.totals.methods ?? []}
          lineTypes={compositionValue?.totals.lineTypes ?? []}
          paymentTotal={compositionValue?.totals.paymentTotal ?? "0.00"}
          lineTotal={compositionValue?.totals.lineTotal ?? "0.00"}
          showComposition={canViewComposition}
          compositionError={composition !== null && !composition.ok ? composition.code : null}
          reportHref={
            canViewComposition
              ? `/reports/revenue?from=${periodFrom}&to=${periodTo}`
              : `/reports/daily-sales?from=${periodFrom}&to=${periodTo}`
          }
          className="xl:col-start-1 xl:row-start-2"
        />
      )}

      <ActivityCard
        transactions={recent?.ok ? recent.value : []}
        href="/transactions"
        errorCode={recent !== null && !recent.ok ? recent.code : null}
        className="md:col-span-2 xl:col-start-1 xl:row-start-3"
      />

      <div
        data-slot="dashboard-right-rail"
        className={`grid min-w-0 gap-6 md:col-span-2 ${
          canViewPayables ? "sm:grid-cols-2" : "sm:grid-cols-1"
        } xl:col-span-4 xl:col-start-9 xl:row-span-2 xl:row-start-2 xl:flex xl:flex-col`}
      >
        {canViewPayables ? (
          payables?.ok ? (
            <PayablesAgingCard
              totalOutstanding={payables.value.totalOutstanding}
              totalPayables={payables.value.totalPayables}
              buckets={payables.value.buckets}
              asOf={payables.value.asOf}
              href="/purchasing/aging"
              className="w-full"
            />
          ) : (
            <SectionErrorCard
              title={messages.dashboard.ledgerPayables.title}
              code={payables?.code ?? "REPORT_UNAVAILABLE"}
              className="w-full"
            />
          )
        ) : null}

        {canViewLowStock ? (
          lowStock?.ok ? (
            <LowStockCard
              count={lowStock.value.count}
              rows={lowStock.value.rows}
              href="/inventory?view=stok&lowStock=true"
              className="w-full"
            />
          ) : (
            <SectionErrorCard
              title={messages.dashboard.ledgerStock.title}
              code={lowStock?.code ?? "REPORT_UNAVAILABLE"}
              className="w-full"
            />
          )
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
            {messages.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeOutlet ? `${activeOutlet.name} · ${formatToday()}` : formatToday()}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">{context.roleLabel}</p>
      </header>

      {!activeOutlet ? (
        <Card className="gap-0 border bg-paper py-0 shadow-none">
          <div className="px-5 py-5">
            <h2 className="text-base font-semibold">{messages.dashboard.noOutletsTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {user.isOwner ? messages.dashboard.noOutletsOwner : messages.dashboard.noOutletsStaff}
            </p>
            {user.isOwner ? (
              <Button asChild className="mt-4 h-11">
                <Link href="/settings/outlets">
                  {messages.settings.outlets.newOutlet}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
        </Card>
      ) : isMechanic ? (
        <div
          data-slot="dashboard-ledger"
          className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-12"
        >
          {mechanicWork?.ok ? (
            <MechanicTodayHero
              report={mechanicWork.value}
              href={`/reports/mechanic-workload?from=${today}&to=${today}`}
              outletName={activeOutlet.name}
            />
          ) : (
            <SectionErrorCard
              title={messages.dashboard.mechanicToday.title}
              code={mechanicWork?.code ?? "REPORT_UNAVAILABLE"}
              className="md:col-span-2 xl:col-span-12"
            />
          )}

          {mechanicWork?.ok ? (
            <MechanicWorkCard
              report={mechanicWork.value}
              href={`/reports/mechanic-workload?from=${today}&to=${today}`}
            />
          ) : null}
        </div>
      ) : (
        ledgerGrid
      )}
    </div>
  );
}
