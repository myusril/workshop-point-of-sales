"use client";

import type {
  Branding,
  OutletSummary,
  SessionPayload,
} from "@workshop-pos/contracts";
import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  Store,
  SunMoon,
  Users,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { NETWORK_ERROR_MESSAGE, readApiError } from "@/components/auth/api-error";
import { ROLE_LABELS } from "@/components/auth/labels";
import { homeBrandLabel, ProductBrand } from "@/components/product-brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  isBackOfficeNavItemActive,
  type BackOfficeNavIcon,
  type BackOfficeNavItem,
} from "@/lib/navigation";

import { resolveActiveOutlet } from "./active-outlet";

const SIDEBAR_STORAGE_KEY = "wpos-sidebar-collapsed";

/**
 * Collapse preference is an external store, not React state copied from an
 * effect: the server renders the expanded rail, then the browser snapshot
 * applies the saved choice without a cascading render.
 */
const collapseListeners = new Set<() => void>();
let collapseCache: boolean | null = null;

function readCollapsedPreference(): boolean {
  if (collapseCache !== null) return collapseCache;
  try {
    collapseCache = window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    collapseCache = false;
  }
  return collapseCache;
}

function subscribeCollapsed(listener: () => void): () => void {
  collapseListeners.add(listener);
  return () => {
    collapseListeners.delete(listener);
  };
}

function writeCollapsedPreference(value: boolean): void {
  collapseCache = value;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(value));
  } catch {
    // Persistence is a convenience; the in-memory snapshot still works.
  }
  for (const listener of collapseListeners) listener();
}

const NAV_ICONS: Record<BackOfficeNavIcon, LucideIcon> = {
  home: LayoutDashboard,
  catalog: Package,
  inventory: Boxes,
  users: Users,
  outlets: Store,
  reports: BarChart3,
  audit: ScrollText,
  settings: Settings,
};

interface BackOfficeShellProps {
  session: SessionPayload;
  /** Role-filtered destinations resolved on the server. */
  navItems: BackOfficeNavItem[];
  /** Buyer product name and logo (FR-071), read on the server. */
  branding: Branding;
  children: ReactNode;
}

interface OutletSwitchAttempt {
  targetId: string;
  targetName: string;
  fromActiveId: string | null;
  path: string;
}

interface OutletFeedback {
  error: string | null;
  switchedOutletName: string | null;
  live: boolean;
  onDismiss: () => void;
}

interface SidebarContentProps {
  session: SessionPayload;
  branding: Branding;
  collapsed: boolean;
  navItems: BackOfficeNavItem[];
  outlets: OutletSummary[];
  activeOutletId: string | null;
  outletPending: boolean;
  outletFeedback: OutletFeedback;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
  onSwitchOutlet: (outletId: string) => void;
  showCollapseToggle: boolean;
}

function SidebarContent({
  session,
  branding,
  collapsed,
  navItems,
  outlets,
  activeOutletId,
  outletPending,
  outletFeedback,
  onToggleCollapsed,
  onNavigate,
  onSwitchOutlet,
  showCollapseToggle,
}: SidebarContentProps) {
  const pathname = usePathname();
  const switcherId = useId();
  const activeOutlet = resolveActiveOutlet(outlets, activeOutletId);
  const showSwitcher = outlets.length > 1;
  const outletUnavailable = activeOutlet === null;
  const roleLabel = ROLE_LABELS[session.user.role];

  return (
    <>
      <div className="bo-sidebar__brand">
        <Link
          href="/"
          className="bo-wordmark"
          aria-label={homeBrandLabel(branding.productName)}
          title={branding.productName}
          onClick={onNavigate}
        >
          <ProductBrand
            productName={branding.productName}
            logoPath={branding.logoPath}
            compact={collapsed}
          />
        </Link>
        {showCollapseToggle ? (
          <button
            type="button"
            className="bo-icon-button"
            aria-label={collapsed ? "Bentangkan menu samping" : "Ciutkan menu samping"}
            aria-pressed={collapsed}
            onClick={onToggleCollapsed}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      <nav className="bo-nav" aria-label="Navigasi utama">
        <ul className="bo-nav__list">
          {navItems.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isBackOfficeNavItemActive(item.href, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="bo-nav__link"
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={onNavigate}
                >
                  <Icon aria-hidden="true" className="bo-nav__icon" />
                  {collapsed ? (
                    <span className="bo-sr-only">{item.label}</span>
                  ) : (
                    <span className="bo-nav__label">{item.label}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="bo-sidebar__footer">
        <div className="bo-outlet" aria-busy={outletPending}>
          {collapsed ? (
            showSwitcher || outletUnavailable ? (
              <button
                type="button"
                className="bo-icon-button"
                aria-label={
                  outletUnavailable
                    ? "Bentangkan menu untuk memilih outlet aktif"
                    : `Bentangkan menu untuk mengganti outlet aktif (saat ini: ${activeOutlet?.name ?? "tidak tersedia"})`
                }
                title={
                  outletUnavailable
                    ? "Pilih outlet aktif"
                    : `Outlet aktif: ${activeOutlet?.name ?? "tidak tersedia"}`
                }
                onClick={() => {
                  onToggleCollapsed?.();
                  window.setTimeout(() => {
                    document.getElementById(switcherId)?.focus();
                  }, 0);
                }}
              >
                <Store aria-hidden="true" />
              </button>
            ) : (
              <span className="bo-sr-only">
                Outlet aktif: {activeOutlet?.name ?? "tidak tersedia"}
              </span>
            )
          ) : (
            <>
              {showSwitcher || (!activeOutlet && outlets.length > 0) ? (
                <label className="bo-field__label" htmlFor={switcherId}>
                  Outlet aktif
                </label>
              ) : (
                <span className="bo-field__label">Outlet aktif</span>
              )}

              {activeOutlet ? (
                showSwitcher ? (
                  <select
                    id={switcherId}
                    className="bo-select"
                    value={activeOutlet.id}
                    disabled={outletPending}
                    aria-describedby={outletPending ? `${switcherId}-pending` : undefined}
                    onChange={(event) => {
                      onSwitchOutlet(event.target.value);
                    }}
                  >
                    {outlets.map((outlet) => (
                      <option key={outlet.id} value={outlet.id}>
                        {outlet.name}
                        {outlet.isActive ? "" : " (nonaktif)"}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="bo-outlet__value" title={activeOutlet.name}>
                    {activeOutlet.name}
                  </span>
                )
              ) : (
                <>
                  {outlets.length > 0 ? (
                    <select
                      id={switcherId}
                      className="bo-select"
                      value=""
                      disabled={outletPending}
                      aria-describedby={`${switcherId}-unavailable${
                        outletPending ? ` ${switcherId}-pending` : ""
                      }`}
                      onChange={(event) => {
                        onSwitchOutlet(event.target.value);
                      }}
                    >
                      <option value="" disabled>
                        Pilih outlet…
                      </option>
                      {outlets.map((outlet) => (
                        <option key={outlet.id} value={outlet.id}>
                          {outlet.name}
                          {outlet.isActive ? "" : " (nonaktif)"}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="bo-outlet__value">Tidak ada outlet yang ditugaskan.</span>
                  )}
                  <p className="bo-field__hint" id={`${switcherId}-unavailable`} role="status">
                    {outlets.length === 0
                      ? "Anda belum ditugaskan ke outlet mana pun. Hubungi Pemilik atau Admin."
                      : "Outlet aktif tidak tersedia. Pilih outlet untuk melanjutkan."}
                  </p>
                </>
              )}
            </>
          )}

          {outletPending ? (
            <p className="bo-field__hint" id={`${switcherId}-pending`} role="status">
              Mengganti outlet aktif…
            </p>
          ) : null}

          {outletFeedback.error ? (
            <div className="bo-alert bo-alert--danger" role={outletFeedback.live ? "alert" : undefined}>
              <p>{outletFeedback.error}</p>
              <Button type="button" variant="secondary" onClick={outletFeedback.onDismiss}>
                Tutup
              </Button>
            </div>
          ) : null}

          <p
            className={
              outletFeedback.switchedOutletName ? "bo-alert bo-alert--success" : "bo-sr-only"
            }
            role={outletFeedback.live ? "status" : undefined}
          >
            {outletFeedback.switchedOutletName
              ? `Outlet aktif diganti ke ${outletFeedback.switchedOutletName}.`
              : ""}
          </p>
        </div>

        <div className="bo-sidebar__identity">
          {collapsed ? (
            <span className="bo-sr-only">
              {session.user.name}, {roleLabel}
              {activeOutlet ? `, ${activeOutlet.name}` : ", outlet aktif belum dipilih"}
            </span>
          ) : (
            <>
              <span className="bo-sidebar__name">{session.user.name}</span>
              <span className="bo-sidebar__meta">
                {roleLabel}
                {activeOutlet
                  ? ` · ${activeOutlet.name}`
                  : outlets.length === 0
                    ? " · Tanpa outlet"
                    : " · Outlet belum dipilih"}
              </span>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      className="bo-icon-button"
      aria-label="Ganti tema terang atau gelap"
      title="Ganti tema"
      onClick={() => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      }}
    >
      <SunMoon aria-hidden="true" />
    </button>
  );
}

function ConnectionChip() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sync = () => {
      setOnline(window.navigator.onLine);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return (
    <span className={online ? "bo-chip bo-chip--success" : "bo-chip bo-chip--warning"} role="status">
      {online ? <Wifi aria-hidden="true" className="size-3" /> : <WifiOff aria-hidden="true" className="size-3" />}
      {online ? "Online" : "Offline"}
    </span>
  );
}

/**
 * Back-office frame: skip link, persistent 264/72 px sidebar (280 px drawer
 * below 1024 px), 56 px top bar with global search, and the `#konten-utama`
 * focus target. Navigation is filtered by the signed-in role.
 */
export function BackOfficeShell({ session, navItems, branding, children }: BackOfficeShellProps) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);

  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsedPreference,
    () => false,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const outlets = session.outlets;
  const activeOutletId = session.session.activeOutletId;
  const pathname = usePathname();
  // The requested target is local only while the server round-trip runs: the
  // displayed outlet stays the server value so a pending switch can never put
  // the old outlet's rows under a new label. The attempt ends as soon as the
  // server stops reporting the pre-switch outlet, so a concurrent change from
  // another tab cannot turn into a phantom pending switch.
  const [switchAttempt, setSwitchAttempt] = useState<OutletSwitchAttempt | null>(null);
  const [refreshStarted, setRefreshStarted] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [error, setError] = useState<{ message: string; path: string; scope: "outlet" | "session" } | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const activeOutlet = resolveActiveOutlet(outlets, activeOutletId);
  const roleLabel = ROLE_LABELS[session.user.role];
  const switchApplied =
    switchAttempt !== null && activeOutletId === switchAttempt.targetId;
  const outletPending =
    switchAttempt !== null && activeOutletId === switchAttempt.fromActiveId;
  const switchedOutletName =
    switchApplied && pathname === switchAttempt.path ? switchAttempt.targetName : null;
  const outletError =
    error?.scope === "outlet" && error.path === pathname ? error.message : null;
  const sessionError =
    error?.scope === "session" && error.path === pathname ? error.message : null;

  useEffect(() => {
    if (!outletPending || !refreshStarted) return;

    // The POST already succeeded; this releases the control only when the
    // refreshed payload never lands, and its copy does not claim otherwise.
    const timer = window.setTimeout(() => {
      setSwitchAttempt(null);
      setRefreshStarted(false);
      setError({
        message:
          "Tampilan outlet belum diperbarui. Muat ulang halaman untuk memastikan outlet aktif.",
        path: switchAttempt?.path ?? pathname,
        scope: "outlet",
      });
    }, 15_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [outletPending, pathname, refreshStarted, switchAttempt]);

  useEffect(() => {
    if (!switchApplied) return;

    // The confirmation is transient: retire the applied attempt so returning
    // to this path later cannot re-announce an old switch.
    const timer = window.setTimeout(() => {
      setSwitchAttempt(null);
      setRefreshStarted(false);
    }, 8_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [switchApplied]);

  function dismissOutletFeedback() {
    setError((current) => (current?.scope === "outlet" ? null : current));
    setSwitchAttempt(null);
  }

  async function switchOutlet(outletId: string) {
    if (outletId.length === 0 || outletId === activeOutletId) return;

    setSwitchAttempt({
      targetId: outletId,
      targetName: outlets.find((outlet) => outlet.id === outletId)?.name ?? "outlet baru",
      fromActiveId: activeOutletId,
      path: pathname,
    });
    setRefreshStarted(false);
    setError(null);

    try {
      const response = await fetch("/api/v1/auth/session/outlet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outletId }),
      });

      if (!response.ok) {
        setSwitchAttempt(null);
        setError({
          message: `${(await readApiError(response)).message} Outlet aktif tidak berubah.`,
          path: pathname,
          scope: "outlet",
        });
        return;
      }

      setRefreshStarted(true);
      router.refresh();
    } catch {
      setSwitchAttempt(null);
      setError({
        message: `${NETWORK_ERROR_MESSAGE} Outlet aktif tidak berubah.`,
        path: pathname,
        scope: "outlet",
      });
    }
  }

  async function signOut() {
    setLogoutPending(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) {
        setError({ message: (await readApiError(response)).message, path: pathname, scope: "session" });
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError({ message: NETWORK_ERROR_MESSAGE, path: pathname, scope: "session" });
    } finally {
      setLogoutPending(false);
    }
  }

  const sidebarProps = {
    session,
    branding,
    collapsed,
    navItems,
    outlets,
    activeOutletId,
    outletPending,
    outletFeedback: {
      error: outletError,
      switchedOutletName,
      live: false,
      onDismiss: dismissOutletFeedback,
    },
    onSwitchOutlet: (outletId: string) => {
      void switchOutlet(outletId);
    },
  };

  return (
    <div className="bo-shell" data-collapsed={collapsed ? "true" : "false"}>
      <p className="bo-sr-only" role="status" aria-live="polite">
        {switchedOutletName ? `Outlet aktif diganti ke ${switchedOutletName}.` : ""}
      </p>
      <p className="bo-sr-only" role="alert" aria-live="assertive">
        {outletError ?? ""}
      </p>

      <a className="bo-skip-link" href="#konten-utama">
        Lewati ke konten utama
      </a>

      <aside className="bo-sidebar" aria-label="Bilah samping">
        <SidebarContent
          {...sidebarProps}
          showCollapseToggle
          onToggleCollapsed={() => {
            writeCollapsedPreference(!collapsed);
          }}
        />
      </aside>

      <div className="bo-frame">
        <header className="bo-topbar">
          <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
            <Dialog.Trigger asChild>
              <button type="button" className="bo-icon-button bo-topbar__menu" aria-label="Buka menu navigasi">
                <Menu aria-hidden="true" />
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim" />
              <Dialog.Content className="bo-drawer" aria-describedby={undefined}>
                <Dialog.Title className="bo-sr-only">Menu navigasi</Dialog.Title>
                <div className="bo-sidebar__brand">
                  <span className="bo-wordmark">Menu</span>
                  <Dialog.Close asChild>
                    <button type="button" className="bo-icon-button" aria-label="Tutup menu navigasi">
                      <X aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>
                <SidebarContent
                  {...sidebarProps}
                  collapsed={false}
                  showCollapseToggle={false}
                  outletFeedback={{ ...sidebarProps.outletFeedback, live: true }}
                  onNavigate={() => {
                    setDrawerOpen(false);
                  }}
                />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Link
            href="/"
            className="bo-topbar__mobile-brand"
            aria-label={homeBrandLabel(branding.productName)}
            title={branding.productName}
          >
            <ProductBrand
              productName={branding.productName}
              logoPath={branding.logoPath}
            />
          </Link>

          <form className="bo-search" action="/catalog" method="get" role="search">
            <label className="bo-sr-only" htmlFor="bo-global-search">
              Telusuri katalog
            </label>
            <Input
              ref={searchRef}
              id="bo-global-search"
              name="q"
              type="search"
              placeholder="Cari produk atau jasa"
              autoComplete="off"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.value = "";
                }
              }}
            />
            <Button type="submit" variant="secondary">
              Cari
            </Button>
          </form>

          <div className="bo-topbar__meta">
            <span
              className="bo-outlet-chip"
              title={activeOutlet ? `Outlet aktif: ${activeOutlet.name}` : "Outlet belum dipilih"}
            >
              <Store aria-hidden="true" className="size-3" />
              <span>{activeOutlet?.name ?? "Outlet belum dipilih"}</span>
            </span>

            <ConnectionChip />

            <ThemeToggle />

            <div className="bo-topbar__identity">
              <span className="bo-topbar__name">{session.user.name}</span>
              <span className="bo-topbar__role">
                {roleLabel}
                {activeOutlet
                  ? ` · ${activeOutlet.name}`
                  : outlets.length === 0
                    ? " · Tanpa outlet"
                    : " · Outlet belum dipilih"}
              </span>
            </div>

            <Button
              variant="secondary"
              disabled={logoutPending}
              onClick={() => {
                void signOut();
              }}
            >
              {logoutPending ? "Keluar…" : "Keluar"}
            </Button>
          </div>

          {sessionError ? (
            <p className="bo-alert bo-alert--danger bo-span-full" role="alert">
              {sessionError}
            </p>
          ) : null}
        </header>

        <div id="konten-utama" className="bo-main" tabIndex={-1}>
          {children}
        </div>
      </div>
    </div>
  );
}
