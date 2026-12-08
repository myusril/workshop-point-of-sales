import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChartColumn, ClipboardList, Package, ReceiptText, Wallet, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getBackofficeContext, type BackofficeRole } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.reports.index.title };

type ReportCard = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  roles: readonly BackofficeRole[];
};

const reportCards: ReportCard[] = [
  {
    href: "/reports/daily-sales",
    title: messages.reports.index.cards.dailySales.title,
    description: messages.reports.index.cards.dailySales.description,
    icon: ReceiptText,
    roles: ["owner", "admin", "cashier"],
  },
  {
    href: "/reports/revenue",
    title: messages.reports.index.cards.revenue.title,
    description: messages.reports.index.cards.revenue.description,
    icon: Wallet,
    roles: ["owner", "admin"],
  },
  {
    href: "/reports/mechanic-workload",
    title: messages.reports.index.cards.workload.title,
    description: messages.reports.index.cards.workload.description,
    icon: Wrench,
    roles: ["owner", "admin", "mechanic"],
  },
  {
    href: "/reports/stock",
    title: messages.reports.index.cards.stock.title,
    description: messages.reports.index.cards.stock.description,
    icon: Package,
    roles: ["owner", "admin"],
  },
  {
    href: "/purchasing/aging",
    title: messages.reports.index.cards.aging.title,
    description: messages.reports.index.cards.aging.description,
    icon: ChartColumn,
    roles: ["owner", "admin"],
  },
  {
    href: "/reports/void-log",
    title: messages.reports.index.cards.voidLog.title,
    description: messages.reports.index.cards.voidLog.description,
    icon: ClipboardList,
    roles: ["owner", "admin"],
  },
];

export default async function ReportsIndexPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.reports.eyebrow}
          title={messages.reports.index.title}
          description={messages.reports.index.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const cards = reportCards.filter((card) => card.roles.includes(context.role));
  if (cards.length === 0) return <AccessDenied />;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.reports.eyebrow}
        title={messages.reports.index.title}
        description={messages.reports.index.description}
      />

      <ul
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label={messages.reports.index.title}
      >
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <li key={card.href}>
              <Link
                href={card.href}
                className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Card className="flex h-full flex-col transition-colors group-hover:bg-muted/30">
                  <CardHeader>
                    <span
                      className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"
                      aria-hidden
                    >
                      <Icon className="size-5" />
                    </span>
                    <CardTitle className="mt-1">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
