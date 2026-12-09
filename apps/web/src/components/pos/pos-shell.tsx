"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  Search,
  ShoppingCart,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { messages } from "@/lib/messages";
import { BrandMark } from "@/components/brand-mark";
import { NavUser } from "@/components/nav-user";
import { PosWorkspaceProvider, usePosWorkspace } from "@/components/pos/pos-workspace";
import { TeamSwitcher } from "@/components/team-switcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type PosRole = "owner" | "admin" | "cashier" | "mechanic" | "staff";

type PosShellProps = {
  user: { name: string; email: string };
  roleLabel: string;
  role: PosRole;
  isOwner: boolean;
  outlets: OutletSummary[];
  activeOutlet: OutletSummary | null;
  todayLabel: string;
  children: React.ReactNode;
};

function MenuLink({
  href,
  label,
  icon: Icon,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  onNavigate: () => void;
}) {
  return (
    <Button asChild variant="ghost" className="w-full justify-start">
      <Link href={href} onClick={onNavigate}>
        <Icon aria-hidden />
        {label}
      </Link>
    </Button>
  );
}

function PosFrame({
  user,
  roleLabel,
  role,
  isOwner,
  outlets,
  activeOutlet,
  todayLabel,
  children,
}: PosShellProps) {
  const { query, setQuery, setCartOpen, cartTriggerRef, cartCount, cartTotal } = usePosWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const canViewTransactions = role === "owner" || role === "admin" || role === "cashier";
  const canViewInventory = role === "owner" || role === "admin" || role === "cashier";
  const cartLabel =
    cartCount > 0
      ? messages.pos.cartButtonWithCount.replace("{count}", String(cartCount))
      : messages.pos.cartButton;

  return (
    <div className="flex min-h-svh flex-col bg-muted/30 lg:h-svh lg:min-h-0 lg:overflow-hidden">
      <a
        href="#main-content"
        data-print-hidden
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:ring-2 focus:ring-ring focus:outline-none"
      >
        {messages.shell.skipToContent}
      </a>

      <header
        role="banner"
        data-print-hidden
        className="sticky top-0 z-40 shrink-0 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85"
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-2 lg:flex lg:h-16 lg:gap-3 lg:px-4 lg:py-0">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={messages.pos.menuLabel}
                  className="lg:hidden"
                >
                  <Menu className="size-5" aria-hidden />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" showCloseButton={false} className="w-80 max-w-[90vw] p-0">
                <SheetHeader className="border-b p-4 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <SheetTitle>{messages.pos.menuTitle}</SheetTitle>
                      <SheetDescription>{messages.pos.menuDescription}</SheetDescription>
                    </div>
                    <SheetClose asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={messages.common.close}
                      >
                        <X className="size-4" aria-hidden />
                      </Button>
                    </SheetClose>
                  </div>
                </SheetHeader>
                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {messages.shell.activeOutlet}
                    </p>
                    <TeamSwitcher
                      variant="topbar"
                      outlets={outlets}
                      activeOutletId={activeOutlet?.id ?? null}
                      isOwner={isOwner}
                      nextPath="/pos"
                    />
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="size-3.5" aria-hidden />
                      {todayLabel}
                    </p>
                  </div>

                  <nav aria-label={messages.shell.primaryNavigation} className="space-y-1">
                    <MenuLink
                      href="/dashboard"
                      label={messages.nav.dashboard}
                      icon={LayoutDashboard}
                      onNavigate={() => setMenuOpen(false)}
                    />
                    {canViewTransactions ? (
                      <>
                        <MenuLink
                          href="/transactions"
                          label={messages.nav.transactions}
                          icon={ReceiptText}
                          onNavigate={() => setMenuOpen(false)}
                        />
                        <MenuLink
                          href="/customers"
                          label={messages.nav.customers}
                          icon={Users}
                          onNavigate={() => setMenuOpen(false)}
                        />
                      </>
                    ) : null}
                    {canViewInventory ? (
                      <MenuLink
                        href="/inventory"
                        label={messages.nav.inventory}
                        icon={Package}
                        onNavigate={() => setMenuOpen(false)}
                      />
                    ) : null}
                  </nav>

                  <Button asChild variant="outline" className="w-full justify-start">
                    <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
                      <LayoutDashboard aria-hidden />
                      {messages.pos.backoffice}
                    </Link>
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            <Link href="/pos" className="flex min-w-0 items-center gap-2">
              <BrandMark className="hidden sm:flex" />
              <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
              <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
                {messages.pos.title}
              </h1>
            </Link>
          </div>

          <div className="hidden min-w-0 items-center gap-2 lg:flex">
            <TeamSwitcher
              variant="topbar"
              outlets={outlets}
              activeOutletId={activeOutlet?.id ?? null}
              isOwner={isOwner}
              nextPath="/pos"
            />
            <span className="hidden items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground lg:flex">
              <CalendarDays className="size-3.5" aria-hidden />
              <span>{todayLabel}</span>
            </span>
          </div>

          <div className="col-span-3 row-start-2 w-full min-w-0 lg:col-auto lg:row-auto lg:flex lg:flex-1 lg:justify-center">
            <div className="relative w-full max-w-xl">
              <Label htmlFor="pos-catalogue-search" className="sr-only">
                {messages.pos.searchLabel}
              </Label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                id="pos-catalogue-search"
                type="search"
                value={query}
                maxLength={120}
                placeholder={messages.pos.searchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
                aria-describedby="pos-catalogue-search-hint"
                className="h-10 bg-background pl-9"
              />
              <p id="pos-catalogue-search-hint" className="sr-only">
                {messages.pos.searchHint}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <p
              aria-live="polite"
              className="hidden items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium whitespace-nowrap tabular-nums lg:flex"
            >
              <ShoppingCart className="size-4" aria-hidden />
              <span>
                {messages.pos.cartIndicator.replace("{count}", String(cartCount))}
                {cartTotal ? ` · ${cartTotal}` : ""}
              </span>
            </p>

            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={cartLabel}
              onClick={(event) => {
                cartTriggerRef.current = event.currentTarget;
                setCartOpen(true);
              }}
              className="relative lg:hidden"
            >
              <ShoppingCart className="size-5" aria-hidden />
              {cartCount > 0 ? (
                <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] leading-5 font-semibold text-primary-foreground tabular-nums">
                  {cartCount}
                </span>
              ) : null}
            </Button>

            <Button asChild variant="ghost" size="sm" className="hidden lg:inline-flex">
              <Link href="/dashboard">
                <LayoutDashboard aria-hidden />
                {messages.pos.backoffice}
              </Link>
            </Button>

            <NavUser user={user} roleLabel={roleLabel} variant="topbar" />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}

export function PosShell(props: PosShellProps) {
  return (
    <PosWorkspaceProvider>
      <PosFrame {...props} />
    </PosWorkspaceProvider>
  );
}
