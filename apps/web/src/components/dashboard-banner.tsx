import Link from "next/link";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Illustration } from "@/components/illustration";

export function DashboardBanner({
  name,
  outletName,
  canTransact,
  canViewReports,
  isOwner,
}: {
  name: string;
  outletName: string | null;
  canTransact: boolean;
  canViewReports: boolean;
  isOwner: boolean;
}) {
  const description = outletName
    ? messages.dashboard.banner.description(outletName)
    : isOwner
      ? messages.dashboard.banner.noOutletOwner
      : messages.dashboard.banner.noOutletStaff;

  return (
    <Card className="gap-0 overflow-hidden border-accent/30 bg-gradient-to-br from-accent/50 via-card to-card">
      <div className="grid items-center gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-foreground">
            {messages.dashboard.banner.eyebrow}
          </p>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {messages.dashboard.banner.title}, {name}
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">{description}</p>
          {canTransact || canViewReports ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {canTransact ? (
                <Button asChild>
                  <Link href="/transactions/new">{messages.dashboard.banner.primary}</Link>
                </Button>
              ) : null}
              {canViewReports ? (
                <Button asChild variant="outline">
                  <Link href="/reports">{messages.dashboard.banner.secondary}</Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        <Illustration
          name="dashboard-welcome"
          decorative
          className="mx-auto h-28 w-auto max-w-full sm:h-32 md:h-40"
        />
      </div>
    </Card>
  );
}
