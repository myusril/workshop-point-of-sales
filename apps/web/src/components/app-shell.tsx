"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChartColumn,
  ClipboardList,
  FlaskConical,
  Hammer,
  LayoutDashboard,
  Package,
  ReceiptText,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { NavUser } from "@/components/nav-user";
import { PosShell } from "@/components/pos/pos-shell";
import { TeamSwitcher } from "@/components/team-switcher";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

type ShellRole = "owner" | "admin" | "cashier" | "mechanic" | "staff";

type AppShellProps = {
  user: { name: string; email: string };
  roleLabel: string;
  role: ShellRole;
  isOwner: boolean;
  outlets: OutletSummary[];
  activeOutlet: OutletSummary | null;
  demoMode: boolean;
  defaultSidebarOpen: boolean;
  todayLabel: string;
  children: React.ReactNode;
};

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}

function NavItem({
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
  onNavigate: () => void;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={label}>
        <Link href={href} aria-current={active ? "page" : undefined} onClick={onNavigate}>
          <Icon aria-hidden />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function Navigation({
  pathname,
  canViewTransactions,
  canViewInventory,
  canUsePurchasing,
  canUseSettings,
  reportLinks,
}: {
  pathname: string;
  canViewTransactions: boolean;
  canViewInventory: boolean;
  canUsePurchasing: boolean;
  canUseSettings: boolean;
  reportLinks: { href: string; label: string; icon: LucideIcon }[];
}) {
  const { setOpenMobile } = useSidebar();
  const onNavigate = () => setOpenMobile(false);

  return (
    <nav aria-label={messages.shell.primaryNavigation} className="flex flex-col gap-1">
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu>
            <NavItem
              href="/dashboard"
              label={messages.nav.dashboard}
              icon={LayoutDashboard}
              active={isActivePath(pathname, "/dashboard")}
              onNavigate={onNavigate}
            />
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      <SidebarGroup>
        <SidebarGroupLabel>{messages.shell.operational}</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {canViewTransactions ? (
              <>
                <NavItem
                  href="/pos"
                  label={messages.nav.pos}
                  icon={ShoppingCart}
                  active={isActivePath(pathname, "/pos")}
                  onNavigate={onNavigate}
                />
                <NavItem
                  href="/transactions"
                  label={messages.nav.transactions}
                  icon={ReceiptText}
                  active={isActivePath(pathname, "/transactions")}
                  onNavigate={onNavigate}
                />
              </>
            ) : null}
            <NavItem
              href="/customers"
              label={messages.nav.customers}
              icon={Users}
              active={isActivePath(pathname, "/customers")}
              onNavigate={onNavigate}
            />
            {canViewInventory ? (
              <NavItem
                href="/inventory"
                label={messages.nav.inventory}
                icon={Package}
                active={isActivePath(pathname, "/inventory")}
                onNavigate={onNavigate}
              />
            ) : null}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      {reportLinks.length > 0 ? (
        <SidebarGroup>
          <SidebarGroupLabel>{messages.nav.reports}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {reportLinks.map((link) => (
                <NavItem
                  key={link.href}
                  href={link.href}
                  label={link.label}
                  icon={link.icon}
                  active={isActivePath(pathname, link.href)}
                  onNavigate={onNavigate}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ) : null}

      {canUsePurchasing ? (
        <SidebarGroup>
          <SidebarGroupLabel>{messages.nav.purchasing}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <NavItem
                href="/purchasing/suppliers"
                label={messages.nav.suppliers}
                icon={Truck}
                active={isActivePath(pathname, "/purchasing/suppliers")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/purchasing/purchase-orders"
                label={messages.nav.purchaseOrders}
                icon={ClipboardList}
                active={isActivePath(pathname, "/purchasing/purchase-orders")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/purchasing/payables"
                label={messages.nav.payables}
                icon={Wallet}
                active={isActivePath(pathname, "/purchasing/payables")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/purchasing/aging"
                label={messages.nav.aging}
                icon={ChartColumn}
                active={isActivePath(pathname, "/purchasing/aging")}
                onNavigate={onNavigate}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ) : null}

      {canUseSettings ? (
        <SidebarGroup>
          <SidebarGroupLabel>{messages.nav.settings}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <NavItem
                href="/settings/outlets"
                label={messages.nav.outlets}
                icon={Building2}
                active={isActivePath(pathname, "/settings/outlets")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/settings/staff"
                label={messages.nav.staff}
                icon={UserCog}
                active={isActivePath(pathname, "/settings/staff")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/settings/mechanics"
                label={messages.nav.mechanics}
                icon={Wrench}
                active={isActivePath(pathname, "/settings/mechanics")}
                onNavigate={onNavigate}
              />
              <NavItem
                href="/settings/services"
                label={messages.nav.services}
                icon={Hammer}
                active={isActivePath(pathname, "/settings/services")}
                onNavigate={onNavigate}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ) : null}
    </nav>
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
        : pathname.startsWith("/settings/services")
          ? messages.nav.services
          : messages.nav.outlets;
    return { group: messages.nav.settings, label };
  }
  if (pathname.startsWith("/customers")) {
    return { group: messages.shell.operational, label: messages.nav.customers };
  }
  if (pathname.startsWith("/pos")) {
    return { group: messages.shell.operational, label: messages.nav.pos };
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
  defaultSidebarOpen,
  todayLabel,
  children,
}: AppShellProps) {
  const pathname = usePathname();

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

  if (pathname === "/pos" || pathname.startsWith("/pos/")) {
    return (
      <PosShell
        user={user}
        roleLabel={roleLabel}
        role={role}
        isOwner={isOwner}
        outlets={outlets}
        activeOutlet={activeOutlet}
        todayLabel={todayLabel}
      >
        {children}
      </PosShell>
    );
  }

  return (
    <SidebarProvider defaultOpen={defaultSidebarOpen} data-app-shell className="bg-muted/30">
      <a
        href="#main-content"
        data-print-hidden
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2 focus:ring-ring focus:outline-none"
      >
        {messages.shell.skipToContent}
      </a>

      <Sidebar variant="inset" collapsible="icon" data-print-hidden className="print:hidden">
        <SidebarHeader>
          <TeamSwitcher
            outlets={outlets}
            activeOutletId={activeOutlet?.id ?? null}
            isOwner={isOwner}
          />
        </SidebarHeader>
        <SidebarContent>
          <Navigation
            pathname={pathname}
            canViewTransactions={canViewTransactions}
            canViewInventory={canViewInventory}
            canUsePurchasing={canUsePurchasing}
            canUseSettings={canUseSettings}
            reportLinks={reportLinks}
          />
        </SidebarContent>
        <SidebarFooter className="gap-2 px-2 py-2">
          <NavUser user={user} roleLabel={roleLabel} />
        </SidebarFooter>
        <SidebarRail
          aria-label={messages.shell.toggleNavigation}
          title={messages.shell.toggleNavigation}
        />
      </Sidebar>

      <SidebarInset id="main-content" tabIndex={-1} className="min-w-0">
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
          role="banner"
          data-print-hidden
          className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/85 md:px-6"
        >
          <SidebarTrigger
            aria-label={messages.shell.toggleNavigation}
            title={messages.shell.toggleNavigation}
          />

          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />

          <Breadcrumb aria-label={messages.shell.breadcrumb} className="hidden sm:block">
            <BreadcrumbList>
              <BreadcrumbItem>
                <span className="text-muted-foreground">{breadcrumb.group}</span>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="font-medium">{breadcrumb.label}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>

        <div
          className={cn(
            "mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
