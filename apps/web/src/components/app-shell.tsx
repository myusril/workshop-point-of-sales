"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChartColumn,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  Users,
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

type AppShellProps = {
  user: { name: string; email: string };
  roleLabel: string;
  isOwner: boolean;
  outlets: OutletSummary[];
  activeOutlet: OutletSummary | null;
  demoMode: boolean;
  children: React.ReactNode;
};

const upcomingNav: Array<{ label: string; icon: LucideIcon }> = [
  { label: messages.nav.transactions, icon: ReceiptText },
  { label: messages.nav.customers, icon: Users },
  { label: messages.nav.inventory, icon: Package },
  { label: messages.nav.reports, icon: ChartColumn },
];

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label={messages.shell.primaryNavigation} className="space-y-5">
      <div className="space-y-1">
        <Link
          href="/dashboard"
          aria-current="page"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md bg-secondary px-2.5 py-2 text-sm font-medium text-secondary-foreground"
        >
          <LayoutDashboard className="size-4.5" aria-hidden />
          {messages.nav.dashboard}
        </Link>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 px-2.5 pb-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {messages.shell.operational}
          </p>
          <Badge
            variant="outline"
            className="border-dashed text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
          >
            {messages.shell.comingSoon}
          </Badge>
        </div>
        {upcomingNav.map((item) => (
          <span
            key={item.label}
            aria-disabled="true"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground"
          >
            <item.icon className="size-4.5" aria-hidden />
            {item.label}
          </span>
        ))}
      </div>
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

export function AppShell({
  user,
  roleLabel,
  isOwner,
  outlets,
  activeOutlet,
  demoMode,
  children,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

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
    <div className="min-h-svh bg-muted/30">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {messages.shell.skipToContent}
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r bg-card lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b px-5">
          <BrandMark showTagline />
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <OutletSwitcher
            outlets={outlets}
            activeOutletId={activeOutlet?.id ?? null}
            isOwner={isOwner}
          />
          <Navigation />
        </div>
        <div className="shrink-0 border-t p-3">
          <UserPanel user={user} roleLabel={roleLabel} className="p-2" />
        </div>
      </aside>

      <div className="flex min-h-svh flex-col lg:pl-72">
        {demoMode ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b bg-accent px-4 py-2 text-xs font-medium text-accent-foreground"
          >
            <FlaskConical className="size-3.5" aria-hidden />
            {messages.shell.demoBanner}
          </div>
        ) : null}

        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:px-6">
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
            <span className="text-muted-foreground">{messages.shell.operational}</span>
            <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
            <span className="font-medium">{messages.nav.dashboard}</span>
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            {activeOutlet ? (
              <span className="hidden max-w-56 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground sm:flex">
                <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden />
                <span className="truncate">{activeOutlet.name}</span>
                <span className="tabular-nums text-muted-foreground/80">{activeOutlet.code}</span>
              </span>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        {menuOpen ? (
          <div id="mobile-navigation" className="border-b bg-card lg:hidden">
            <div className="space-y-5 px-4 py-4">
              <OutletSwitcher
                outlets={outlets}
                activeOutletId={activeOutlet?.id ?? null}
                isOwner={isOwner}
              />
              <Navigation onNavigate={() => setMenuOpen(false)} />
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
