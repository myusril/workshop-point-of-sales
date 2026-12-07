"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChartColumn,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  Truck,
  UserCog,
  Users,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import { initials } from "@/lib/display";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { OutletSwitcher } from "@/components/outlet-switcher";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ShellRole = "owner" | "admin" | "cashier" | "mechanic" | "staff";

type AppShellProps = {
  user: { name: string; email: string };
  roleLabel: string;
  role: ShellRole;
  isOwner: boolean;
  outlets: OutletSummary[];
  activeOutlet: OutletSummary | null;
  demoMode: boolean;
  children: React.ReactNode;
};

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-secondary text-secondary-foreground"
          : "text-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      <Icon className="size-4.5 shrink-0" aria-hidden />
      {label}
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

function Navigation({
  pathname,
  canViewTransactions,
  canViewInventory,
  canUsePurchasing,
  canUseSettings,
  reportLinks,
  onNavigate,
}: {
  pathname: string;
  canViewTransactions: boolean;
  canViewInventory: boolean;
  canUsePurchasing: boolean;
  canUseSettings: boolean;
  reportLinks: { href: string; label: string; icon: LucideIcon }[];
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label={messages.shell.primaryNavigation} className="space-y-5">
      <div className="space-y-1">
        <NavLink
          href="/dashboard"
          label={messages.nav.dashboard}
          icon={LayoutDashboard}
          active={isActivePath(pathname, "/dashboard")}
          onNavigate={onNavigate}
        />
      </div>

      <div className="space-y-1">
        <SectionLabel>{messages.shell.operational}</SectionLabel>
        {canViewTransactions ? (
          <NavLink
            href="/transactions"
            label={messages.nav.transactions}
            icon={ReceiptText}
            active={isActivePath(pathname, "/transactions")}
            onNavigate={onNavigate}
          />
        ) : null}
        <NavLink
          href="/customers"
          label={messages.nav.customers}
          icon={Users}
          active={isActivePath(pathname, "/customers")}
          onNavigate={onNavigate}
        />
        {canViewInventory ? (
          <NavLink
            href="/inventory"
            label={messages.nav.inventory}
            icon={Package}
            active={isActivePath(pathname, "/inventory")}
            onNavigate={onNavigate}
          />
        ) : null}
      </div>

      {reportLinks.length > 0 ? (
        <div className="space-y-1">
          <SectionLabel>{messages.nav.reports}</SectionLabel>
          {reportLinks.map((link) => (
            <NavLink
              key={link.href}
              href={link.href}
              label={link.label}
              icon={link.icon}
              active={isActivePath(pathname, link.href)}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ) : null}

      {canUsePurchasing ? (
        <div className="space-y-1">
          <SectionLabel>{messages.nav.purchasing}</SectionLabel>
          <NavLink
            href="/purchasing/suppliers"
            label={messages.nav.suppliers}
            icon={Truck}
            active={isActivePath(pathname, "/purchasing/suppliers")}
            onNavigate={onNavigate}
          />
          <NavLink
            href="/purchasing/purchase-orders"
            label={messages.nav.purchaseOrders}
            icon={ClipboardList}
            active={isActivePath(pathname, "/purchasing/purchase-orders")}
            onNavigate={onNavigate}
          />
          <NavLink
            href="/purchasing/payables"
            label={messages.nav.payables}
            icon={Wallet}
            active={isActivePath(pathname, "/purchasing/payables")}
            onNavigate={onNavigate}
          />
          <NavLink
            href="/purchasing/aging"
            label={messages.nav.aging}
            icon={ChartColumn}
            active={isActivePath(pathname, "/purchasing/aging")}
            onNavigate={onNavigate}
          />
        </div>
      ) : null}

      {canUseSettings ? (
        <div className="space-y-1">
          <SectionLabel>{messages.nav.settings}</SectionLabel>
          <NavLink
            href="/settings/outlets"
            label={messages.nav.outlets}
            icon={Building2}
            active={isActivePath(pathname, "/settings/outlets")}
            onNavigate={onNavigate}
          />
          <NavLink
            href="/settings/staff"
            label={messages.nav.staff}
            icon={UserCog}
            active={isActivePath(pathname, "/settings/staff")}
            onNavigate={onNavigate}
          />
          <NavLink
            href="/settings/mechanics"
            label={messages.nav.mechanics}
            icon={Wrench}
            active={isActivePath(pathname, "/settings/mechanics")}
            onNavigate={onNavigate}
          />
        </div>
      ) : null}
    </nav>
  );
}

function UserPanel({
  user,
  roleLabel,
  className,
}: {
  user: { name: string; email: string };
  roleLabel: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
          aria-hidden
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Badge variant="secondary" className="font-medium">
          {roleLabel}
        </Badge>
        <SignOutButton />
      </div>
    </div>
  );
}

function breadcrumbFor(pathname: string): { group: string; label: string } {
  if (pathname.startsWith("/reports")) {
    const label = pathname.startsWith("/reports/daily-sales")
      ? messages.reports.nav.dailySales
      : pathname.startsWith("/reports/revenue")
        ? messages.reports.nav.revenue
        : pathname.startsWith("/reports/mechanic-workload")
          ? messages.reports.nav.mechanicWorkload
          : pathname.startsWith("/reports/stock")
            ? messages.reports.nav.stock
            : pathname.startsWith("/reports/void-log")
              ? messages.reports.nav.voidLog
              : messages.reports.index.title;
    return { group: messages.nav.reports, label };
  }
  if (pathname.startsWith("/purchasing")) {
    const label = pathname.startsWith("/purchasing/suppliers")
      ? messages.nav.suppliers
      : pathname.startsWith("/purchasing/purchase-orders")
        ? messages.nav.purchaseOrders
        : pathname.startsWith("/purchasing/payables")
          ? messages.nav.payables
          : messages.nav.aging;
    return { group: messages.nav.purchasing, label };
  }
  if (pathname.startsWith("/settings")) {
    const label = pathname.startsWith("/settings/staff")
      ? messages.nav.staff
      : pathname.startsWith("/settings/mechanics")
        ? messages.nav.mechanics
        : messages.nav.outlets;
    return { group: messages.nav.settings, label };
  }
  if (pathname.startsWith("/customers")) {
    return { group: messages.shell.operational, label: messages.nav.customers };
  }
  if (pathname.startsWith("/transactions")) {
    return { group: messages.shell.operational, label: messages.nav.transactions };
  }
  if (pathname.startsWith("/inventory")) {
    return { group: messages.shell.operational, label: messages.nav.inventory };
  }
  if (pathname.startsWith("/import")) {
    return { group: messages.shell.operational, label: messages.pages.import };
  }
  return { group: messages.shell.operational, label: messages.nav.dashboard };
}

export function AppShell({
  user,
  roleLabel,
  role,
  isOwner,
  outlets,
  activeOutlet,
  demoMode,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const canViewTransactions = role === "owner" || role === "admin" || role === "cashier";
  const canViewInventory = role === "owner" || role === "admin" || role === "cashier";
  const canUsePurchasing = role === "owner" || role === "admin";
  const canUseSettings = role === "owner" || role === "admin";
  const reportLinks =
    role === "owner" || role === "admin"
      ? [
          {
            href: "/reports/daily-sales",
            label: messages.reports.nav.dailySales,
            icon: ReceiptText,
          },
          { href: "/reports/revenue", label: messages.reports.nav.revenue, icon: Wallet },
          {
            href: "/reports/mechanic-workload",
            label: messages.reports.nav.mechanicWorkload,
            icon: Wrench,
          },
          { href: "/reports/stock", label: messages.reports.nav.stock, icon: Package },
          { href: "/purchasing/aging", label: messages.reports.nav.aging, icon: ChartColumn },
          {
            href: "/reports/void-log",
            label: messages.reports.nav.voidLog,
            icon: ClipboardList,
          },
        ]
      : role === "cashier"
        ? [
            {
              href: "/reports/daily-sales",
              label: messages.reports.nav.dailySales,
              icon: ReceiptText,
            },
          ]
        : role === "mechanic"
          ? [
              {
                href: "/reports/mechanic-workload",
                label: messages.reports.nav.myWorkload,
                icon: Wrench,
              },
            ]
          : [];
  const breadcrumb = breadcrumbFor(pathname);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return (
    <div data-app-shell className="min-h-svh bg-muted/30">
      <a
        href="#main-content"
        data-print-hidden
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {messages.shell.skipToContent}
      </a>

      <aside
        data-print-hidden
        className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r bg-card lg:flex"
      >
        <div className="flex h-16 shrink-0 items-center border-b px-5">
          <BrandMark showTagline />
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <OutletSwitcher
            outlets={outlets}
            activeOutletId={activeOutlet?.id ?? null}
            isOwner={isOwner}
          />
          <Navigation
            pathname={pathname}
            canViewTransactions={canViewTransactions}
            canViewInventory={canViewInventory}
            canUsePurchasing={canUsePurchasing}
            canUseSettings={canUseSettings}
            reportLinks={reportLinks}
          />
        </div>
        <div className="shrink-0 border-t p-3">
          <UserPanel user={user} roleLabel={roleLabel} className="p-2" />
        </div>
      </aside>

      <div className="flex min-h-svh flex-col lg:pl-72">
        {demoMode ? (
          <div
            role="status"
            data-print-hidden
            className="flex items-center justify-center gap-2 border-b bg-accent px-4 py-2 text-xs font-medium text-accent-foreground"
          >
            <FlaskConical className="size-3.5" aria-hidden />
            {messages.shell.demoBanner}
          </div>
        ) : null}

        <header
          data-print-hidden
          className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:px-6"
        >
          <Button
            ref={menuButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={menuOpen ? messages.shell.closeMenu : messages.shell.openMenu}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="size-5" aria-hidden />
            ) : (
              <Menu className="size-5" aria-hidden />
            )}
          </Button>

          <div className="min-w-0 lg:hidden">
            <BrandMark />
          </div>

          <nav
            aria-label={messages.shell.breadcrumb}
            className="hidden items-center gap-1.5 text-sm lg:flex"
          >
            <span className="text-muted-foreground">{breadcrumb.group}</span>
            <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
            <span className="font-medium">{breadcrumb.label}</span>
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            {activeOutlet ? (
              <span className="hidden max-w-56 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground sm:flex">
                <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden />
                <span className="truncate">{activeOutlet.name}</span>
                <span className="tabular-nums text-muted-foreground">{activeOutlet.code}</span>
              </span>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        {menuOpen ? (
          <div id="mobile-navigation" data-print-hidden className="border-b bg-card lg:hidden">
            <div className="space-y-5 px-4 py-4">
              <OutletSwitcher
                outlets={outlets}
                activeOutletId={activeOutlet?.id ?? null}
                isOwner={isOwner}
              />
              <Navigation
                pathname={pathname}
                canViewTransactions={canViewTransactions}
                canViewInventory={canViewInventory}
                canUsePurchasing={canUsePurchasing}
                canUseSettings={canUseSettings}
                reportLinks={reportLinks}
                onNavigate={() => setMenuOpen(false)}
              />
              <UserPanel user={user} roleLabel={roleLabel} className="border-t pt-4" />
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
