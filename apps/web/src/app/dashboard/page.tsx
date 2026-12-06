import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Building, Check, ReceiptText, ShieldCheck } from "lucide-react";
import { ACTIVE_OUTLET_COOKIE } from "@/lib/constants";
import { messages } from "@/lib/messages";
import { formatTaxRate, formatToday } from "@/lib/display";
import { getSessionActor } from "@/server/session";
import { getMe } from "@/server/services/me";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.dashboardPageTitle };

export default async function DashboardPage() {
  const actor = await getSessionActor(await headers());
  if (!actor) redirect("/login");

  const me = await getMe(actor);
  const store = await cookies();
  const requestedOutlet = store.get(ACTIVE_OUTLET_COOKIE)?.value;
  const activeOutlet =
    me.outlets.find((outlet) => outlet.id === requestedOutlet) ?? me.outlets[0] ?? null;
  const membership = activeOutlet
    ? actor.memberships.find((item) => item.outletId === activeOutlet.id)
    : undefined;
  const roleKey = me.user.isOwner ? "owner" : (membership?.role ?? "staff");
  const roleLabel = messages.roles[roleKey];
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

  return (
    <AppShell
      user={{ name: me.user.name, email: me.user.email }}
      roleLabel={roleLabel}
      isOwner={me.user.isOwner}
      outlets={me.outlets}
      activeOutlet={activeOutlet}
      demoMode={demoMode}
    >
      <div className="space-y-6">
        <header className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-foreground">
            {messages.dashboard.eyebrow}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {messages.dashboard.title}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {activeOutlet
              ? `${messages.dashboard.subtitle} Outlet ${activeOutlet.name}.`
              : me.user.isOwner
                ? messages.dashboard.noOutletsOwner
                : messages.dashboard.noOutletsStaff}
          </p>
        </header>

        {activeOutlet ? (
          <>
            <section
              aria-label={messages.dashboard.contextLabel}
              className="overflow-hidden rounded-xl border bg-card shadow-sm"
            >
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
            </section>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>{messages.dashboard.activityTitle}</CardTitle>
                  <CardDescription>{messages.dashboard.activityDescription}</CardDescription>
                </CardHeader>
                <CardContent>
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
                </CardContent>
              </Card>

              <Card>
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
                        {me.user.isOwner
                          ? messages.dashboard.ownerAccess
                          : messages.dashboard.assignedAccess}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </div>

            <section
              aria-label={messages.dashboard.foundationTitle}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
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
            </section>
          </>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
                <span
                  className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
                  aria-hidden
                >
                  <Building className="size-5" />
                </span>
                <p className="mt-4 text-sm font-semibold">{messages.dashboard.noOutletsTitle}</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  {me.user.isOwner
                    ? messages.dashboard.noOutletsOwner
                    : messages.dashboard.noOutletsStaff}
                </p>
                {me.user.isOwner ? (
                  <div className="mt-4">
                    <Badge variant="outline">{messages.roles.owner}</Badge>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
