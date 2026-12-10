# Accessibility Audit — Workshop POS

| Field | Value |
|---|---|
| Status | WP8 manual WCAG 2.1 AA evidence plus WP9–WP22 re-audits; not a legal certification |
| Date | 2026-12-10 |
| Branch | `feat/wp22-workshop-ledger-redesign` (working tree, not committed); see §1.13 for the latest run |
| Build | Production Compose build on the WP9 branch; later sections use disposable PostgreSQL 17 dev servers with synthetic global-setup fixtures, same Lighthouse/manual method where stated |
| Seed | One synthetic Owner + demo seed; `example.com` accounts only |
| Tooling | Lighthouse 12.8.2 / Chrome 158.0.8127.108; Playwright 1.65.2 / Chrome for Testing 159.0.8154.6 |
| Result | Latest WP22 run in §1.13; historical Lighthouse **8/8 ≥ 0.90**, **35/35** WP9 manual checks, zero external `undraw.co` requests; P3 `heading-order` residual on `/reports` and transaction detail documented (§5) |

> This audit records observed browser evidence on a disposable production build. It is not a
> full WCAG conformance audit, a screen-reader certification, or legal advice. Dark-mode contrast
> was not measured by Lighthouse; see the limitations in §7.

## 1. Method and environment

- Disposable Compose project `wp8-a11y` built from the repository `Dockerfile` production
  targets. Caddy served HTTP on `localhost:8090` (host mapping `8090 -> 80`); the web container
  was published on `8092` and reached through Caddy. The project, database volume, and seed were
  created for this audit and are removable.
- Isolated database and volumes; synthetic demo seed (`SEED_DEMO_DATA=true`) and a one-time
  synthetic Owner (`owner@example.com`). No repository `.env` or tracked file was used for the
  seed.
- Seed result: **2 outlets, 3 customers, 3 vehicles, 4 parts, 23 transactions, 18 payments**;
  demo report reconciliation variance `0.00` for both outlets.
- `/api/health` returned **200** with `{"data":{"status":"ok","database":"ok"}}`. Owner login
  returned a `__Secure-workshop-pos.session_token` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`);
  `/api/v1/me` returned **200** with `isOwner: true`.
- Lighthouse ran on 2026-12-07T18:11:00Z in **light mode only**, with the Owner cookie supplied
  as a request header. Threshold unchanged: accessibility score **≥ 0.90**.
- Manual checks used Playwright 1.65.2 with Chrome for Testing 159.0.8154.6:
  - real keyboard `Tab` / `ArrowRight` / `Enter` / `Escape` events;
  - viewports **1440×900** and **390×844**;
  - light theme and dark theme toggled through the visible user-menu item;
  - 200% reflow probe at **640×450 CSS px**;
  - DOM-visible interactive elements and table semantics checked on every audited page.
- **QA-2 re-verification (2026-12-08):** a second disposable project, `wp8-qa2`, was built
  from the same production targets with a fresh PostgreSQL volume and seed. Caddy served HTTP
  on `localhost:8093` (web container `8094`). Seed counts and reconciliation matched QA-1
  exactly (2 outlets, 3 customers, 3 vehicles, 4 parts, 23 transactions, 18 payments, variance
  `0.00`). Lighthouse **12.8.2 / Chrome 158.0.8127.108** reran the same eight URLs on
  **2026-12-07T18:44:15Z** in light mode with mobile emulation (form factor `mobile`,
  412×823, DSF 1.75) and the Owner cookie header. The focused focus/ARIA checks below were
  repeated independently with Playwright on the production build, not taken from the builder.
- No test threshold, Lighthouse rule, or lint rule was suppressed or weakened.

### 1.1 WP9 re-audit (2026-12-08)

- Branch `feat/wp9-ui-docs-parity-undraw` on a disposable production Compose build with a fresh
  PostgreSQL 17 volume and synthetic Owner/seed. No repository `.env` or real personal data was used.
- Lighthouse 12.8.2 / Chrome 158.0.8127.108 reran the same eight existing URLs in light mode with
  mobile emulation and the Owner cookie header: **8/8 ≥ 0.90**, no suppressed audits. The
  `heading-order` 0.98 residual remains on `/reports` and transaction detail; `/dashboard` is 1.00 after the banner `h2` fixed the prior h1→h3 order.
- Manual Playwright checks passed **35/35** for the WP9 surfaces:
  - **TeamSwitcher:** keyboard open/close, `aria-expanded`, one `aria-checked` active outlet,
    Enter/Space selection, redirect, pending disabled state, focus return.
  - **NavUser:** desktop `data-side="right"`, 390 `data-side="bottom"` (or Radix-flipped top when
    the footer has no room), `align="end"`, theme/sign-out items, focus return.
  - **Dashboard banner:** one `h1` then banner `h2`, distinct CTA names, 390 single-column and
    1440 two-column layout, light and dark, no horizontal overflow.
  - **POS `/pos`:** catalogue→cart tab order, service/part add buttons, catalogue-first
    stacking at 390, sticky checkout rail at 1440, light and dark, no page-level overflow.
  - **unDraw:** eight local `/illustrations/*` assets return 200; decorative images use empty `alt`;
    **zero requests to `undraw.co`** during the audit.
- Dark-mode evidence in this re-audit is structural/behavioural only; colour contrast remains
  unmeasured, as recorded in §6.

### 1.2 WP10 re-audit (2026-12-08)

- Creation moved to `/pos`; `/transactions/new` answers with an HTTP **307** `location: /pos`
  route handler. The POS page has its own `h1`, POS nav item with `aria-current="page"`, and
  breadcrumb.
- Playwright verifies the card catalogue on a disposable PostgreSQL 17 dev server at 390/1440
  and light/dark: Sparepart/Jasa cards render 2 columns at 390 and 4 at 1440, add buttons are
  named “Tambah {name} ke keranjang” with a measured height ≥44 px, empty/no-result states use
  the unDraw `EmptyState`, and the page has no horizontal overflow. The existing cart, sticky
  rail, keyboard tab order, and stock/override flow remain green.
- Lighthouse was not rerun for WP10 (no colour/token change); the WP9 scores above remain the
  last measured evidence.

### 1.3 WP11 index layout and action re-audit (2026-12-08)

- Branch `feat/wp11-index-layout-actions`, disposable PostgreSQL 17 dev server, synthetic
  global-setup fixtures only (no real or copied data). Lighthouse was not rerun; no colour or
  token changed.
- New Playwright spec `e2e/wp11-index-layout-actions.spec.ts` runs **8/8** at **390×844**,
  **768×1024**, **1024×768**, and **1440×900**, light and dark (152 route checks over 19 index
  routes). On every route it asserts: one `h1` and one `PageHeader`; `documentElement`/`body`
  `scrollWidth` ≤ viewport + 1; the `h1` has no horizontal text clipping (`scrollWidth` ≤
  `clientWidth` + 1); header actions never overlap the title block, stack below it below
  `lg` (390 and 768), and sit beside it at 1024/1440 with the title block retaining at least
  35% of the header width; stat cards contained by their grid, equal height within a row
  (≤1 px), and non-overlapping; table actions expose text plus at least one `svg` and computed
  at-rest `background-color: rgba(0, 0, 0, 0)`, zero/none border, and `box-shadow: none`.
- Required stat grids were observed on aging (totals and five buckets), daily sales, revenue,
  stock, and void log. Required text+icon actions were observed on customers, inventory
  catalogue/stock, and settings outlets/staff/mechanics/services. Purchasing and transaction
  routes were checked for overflow and header rhythm with an empty or fixture-light dataset.
- Focused regression run (not the full suite): WP2 customers/inventory/settings **8/8**; WP3
  transactions **8/8**; WP4 suppliers/payables-aging **4/4**; WP5 reports **5/5**; WP9
  POS/services **9/9** — **34/34**. No threshold or rule was suppressed.

### 1.4 WP12 POS workspace re-audit (2026-12-09)

- Branch `feat/wp12-pos-workspace-redesign`, disposable PostgreSQL 17 dev server, synthetic
  global-setup fixtures only. QA reran the eight existing Lighthouse URLs after the WP12
  focus/accessible-name fixes: **8/8 ≥ 0.90**, with `/pos` **1.00**; no rule was suppressed.
- New/updated Playwright POS workspace spec runs **6/6**: no backoffice Sidebar/navigation,
  breadcrumb, `PageHeader`, or demo banner on `/pos`; one `h1` (“POS”) in the topbar; the topbar
  outlet switch stays on `/pos`; desktop catalogue precedes the sticky order panel; 2/3/4 card
  columns at 390/768/1440 with ≥44 px add controls; the date remains visible at the `lg`
  breakpoint (1024) where the mobile menu is hidden; the 390 sticky cart bar opens a full-height
  “Pesanan” Sheet; line details are edited in a named dialog; light/dark and 390/768/1440 have no
  page-level horizontal overflow.
- Keyboard checks retained: Sparepart/Jasa tabs accept focus and `ArrowRight`, all line
  steppers/detail/remove controls are named, add buttons use unique “Tambah {name} ke keranjang”
  names, and the cashier flow exposes no price/discount override controls. The customer dialog,
  line-detail dialog, and cart Sheet return focus to their opening trigger on `Escape`
  (`activeElement` is the trigger, not `BODY`). Accessible names include visible text for the
  avatar/user menu, outlet trigger, and sticky cart bar; axe-core
  `label-content-name-mismatch` reports **0** at 1440 and 390.
- Focused regression run (not the full suite): WP3 transactions/payments/void **11/11**, WP9
  services/shell **8/8**, WP12 POS **6/6**, plus the 101-check QA harness. No threshold or rule
  was suppressed. The WP8/WP9 `heading-order` residual on `/reports` and transaction detail
  remains unchanged.

### 1.5 WP13 shared index filter bar re-audit (2026-12-09)

- Branch `feat/wp13-index-filter-layout`, base `e6deccc`, fresh disposable PostgreSQL 17,
  synthetic global-setup fixtures only. No colour or token changed. Lighthouse 12.8.2 reran all
  eight URLs at **8/8 ≥0.90**; only the documented A11Y-5 `heading-order` residual remains on
  `/reports` and transaction detail (0.98), with no new audit failure.
- New `e2e/wp13-index-filter-bar.spec.ts` **11/11**: 13 filter routes (transactions, customers,
  inventory catalogue/stock, purchasing suppliers/POs/payables/aging, reports
  daily-sales/revenue/stock/void-log/mechanic-workload) at **390×844**, **768×1024**,
  **1024×768**, and **1440×900**, light and dark, plus 640×450 light/dark for 200% reflow.
- Per route the spec asserts: one visible `form[role="search"]` with a non-empty
  `aria-label`; computed field tracks exactly 1/2/3/4 at the four widths (one column at 200%);
  every visible search/date/select/checkbox control is **40 px ± 1**; every control is
  label-associated and ids are unique inside the bar; fields never overlap or exceed the bar;
  the search field spans wider than select tracks where both exist; `documentElement`/`body`
  `scrollWidth` ≤ viewport + 1; the action footer sits below the fields with primary Apply
  first and ghost Reset second, right-aligned at ≥640 and full-width stacked at 390; and the
  first control shows a focus ring.
- Apply/Reset behavior: filling search where present (reports submit their default range)
  changes the query string, reveals Reset, and Reset returns exactly to the href declared on
  the link. Preserved for all 13 routes.
- Checkbox label: clicking “Tampilkan nonaktif” checks `#inventory-include-inactive`.
- Filter-bar screenshots for Founder visual review: 78 captures (13 routes × 390/768/1440 ×
  light/dark) outside the repository; not committed.
- Full aggregate on the fresh database: Playwright **73/73** (62 existing + 11 WP13);
  typecheck, lint, format check, and UI guard 0 violations + 10/10 fixtures green. No threshold
  or rule was suppressed.

### 1.6 WP14 settings navigation re-audit (2026-12-09)

- Branch `feat/wp14-remove-settings-tabs`, synthetic global-setup fixtures on a disposable
  PostgreSQL 17 database. The duplicate in-page settings Tabs were removed; the sidebar
  Pengaturan group is the only settings navigation.
- Targeted Playwright **18/18**: WP8 UI-library **6/6** (including inventory-only
  `aria-controls` and the new settings contract), WP2 settings **4/4**, WP11 index layout
  **8/8** across 390/768/1024/1440 light/dark.
- Settings contract: `/settings/outlets`, `/settings/staff`, `/settings/mechanics`, and
  `/settings/services` each expose **zero** `[role="tab"]` and `[role="tablist"]`; the sidebar
  link for the current route is the only `aria-current="page"` navigation at **390** and
  **1440**; the mobile Sheet still opens the settings group; no page-level horizontal overflow;
  `/settings` redirects to `/settings/outlets`.
- 16 settings screenshots (4 routes × 390/1440 × light/dark) captured outside the repository for
  Founder visual review; not committed.
- Full aggregate on the fresh database: Playwright **74/74**; `npm run typecheck`, `npm run lint`,
  `npm run format:check`, and `npm run ui:guard` green (0 violations + 10/10 fixtures). No
  threshold or rule was suppressed. Lighthouse 12.8.2 reran all eight URLs at **8/8 ≥0.90**;
  `/settings/outlets` is **1.00**, and only the documented A11Y-5 `heading-order` residual
  remains on `/reports` and transaction detail (0.98). No new audit failure.

### 1.7 WP15 dashboard summary and light primary contrast (2026-12-09)

- Branch `feat/wp15-dashboard-stats-primary-buttons`, base `e2054ce`; disposable PostgreSQL 17
  dev server with synthetic global-setup fixtures only. No API, schema, domain, payment, stock,
  mobile, or service-catalogue change.
- `/dashboard` removes the visible `PageHeader` title/subtitle. The banner is the first visual
  block; heading order is one **sr-only `h1`** (“Dasbor”), the banner `h2`, a “Ringkasan hari
  ini” `h2`, then the existing activity/outlet `h3` panels. There is no second visible title and
  no `[data-slot='page-header']`.
- The stat summary uses the shared `StatCard`/`StatGrid`: **1 column at 390**, **2 at 768**, and
  **4 at 1440**, equal-height cards with tabular values. Owner/Admin see final sales, final
  transaction count, average ticket, and outstanding supplier payables; Cashier sees the same
  financial trio plus low-stock count; Mechanic sees only self labour-line count and quantity,
  with no `Rp` totals. Data comes from the existing daily-sales, aging, stock, and
  mechanic-workload services for the active outlet, using the Jakarta calendar day and the
  final/void rules already frozen by reports.
- Light primary tokens are `--primary: 28 90% 32%` with `--primary-foreground: 0 0% 100%`;
  `--ring`, `--sidebar-primary`, and `--sidebar-ring` use the same copper-amber. The browser
  computed **6.08:1** for white on the resting primary and **4.95:1** for the `primary/90` hover
  surface composited on white. Dark-theme primary tokens are unchanged.
- New `e2e/wp15-dashboard-stats-primary-buttons.spec.ts` **4/4**: hidden single `h1`/banner-first
  hierarchy, no visible `PageHeader`, 1/2/4 columns at 390/768/1440 light/dark, role-aware cards,
  and white primary text at ≥4.5:1 on dashboard, settings, and POS samples. WP9’s dashboard
  heading assertion now expects the sr-only title; WP11 accepts the banner-first dashboard and
  scans visible stat grids. The existing WP3 transactions loading-state E2E now holds
  `service_transactions` in a test-only lock while the streamed loading shell is visible, then
  releases it; no production route or query changed.
- Four dashboard screenshots (390/1440 × light/dark) were captured outside the repository for
  Founder visual review; not committed. Lighthouse was not rerun; the primary contrast evidence
  above is browser-computed rather than a Lighthouse colour audit.
- Full aggregate on the fresh database: Playwright **78/78**; `npm run typecheck`, `npm run lint`,
  `npm run format:check`, and `npm run ui:guard` green (0 violations + 10/10 fixtures). No
  threshold or rule was suppressed.

### 1.8 WP16 outlet switcher direction and icons (2026-12-09)

- Branch `feat/wp16-outlet-switcher-direction-icon`, base `09d40c1`; disposable PostgreSQL 17 dev
  server with synthetic global-setup fixtures. No API, schema, domain, mobile, or runtime dependency
  change; no `components/ui/**` edit.
- `TeamSwitcher` resolves the popup side from the existing 768 px shell breakpoint: desktop
  `data-side="right"` at 1440/1024/768 and mobile `data-side="bottom"` in the 390 Sheet, both
  `data-align="start"` with `sideOffset=4`. Measured menu and trigger widths matched exactly
  (224/224 at 1440, 271/271 at 390), and the resolved menu boxes stayed inside the viewport at all
  four widths.
- The trigger keeps its accessible name (`{outlet} {code} {role} — Ganti outlet`),
  `aria-haspopup="menu"`, `aria-expanded`, `aria-busy`, and the pending disabled state. The leading
  tile uses a `Building2` icon; the trailing indicator is `ChevronsUpDown`, replaced by a spinner
  while pending. Each menu item uses a decorative `Building2` icon, the outlet name, muted code,
  exactly one checked indicator, and `aria-label` = outlet name so the code is not double-announced;
  icons are `aria-hidden`.
- Targeted Playwright **11/11**: `wp9-shell` **5/5** (desktop right, 390 Sheet bottom, keyboard
  open and `Escape` focus return, one checked active outlet, icon selectors, keyboard switch, and
  no-clipping boxes at 390/768/1024/1440) and `wp9-pos` **6/6**. `selectOutlet`, route `next`,
  active-outlet resolution, role/Owner labels, mobile Sheet close, and the no-outlet state are
  unchanged.
- Four screenshots (390/1440 × light/dark) were captured outside the repository for Founder visual
  review; not committed.
- Full aggregate on the fresh database: Playwright **79/79** (the 78 existing tests plus the new
  responsive direction test); `npm run typecheck`, `npm run lint`, and `npm run format:check` green;
  `npm run ui:guard` reports 0 violations and the 10/10 self-test fixtures pass. No threshold or
  rule was suppressed.

### 1.9 WP17 index filter toolbar and table card (2026-12-09)

- Branch `feat/wp17-index-filter-table-card`, base `e5269f7`; disposable PostgreSQL 17 dev
  server with synthetic global-setup fixtures only. No API, schema, domain, payment, stock,
  mobile, POS, settings, dashboard, dependency, or `components/ui/**` change.
- All 13 index routes render exactly one `[data-slot='index-list-card']`. The filter toolbar is
  inside that card, its divider is followed directly by the table header, and empty states,
  filter-error alerts, and pagination live in the same card. No separate filter Card or footer
  action row remains. Report pages keep summary stat cards outside the report card.
- Toolbar actions: zero apply/Cari/Terapkan buttons; one inline ghost Reset with the accessible
  name “Atur ulang” at the end of the toolbar. Selects, checkboxes, and valid dates apply on
  change; text applies after a 350 ms debounce or Enter while focus and caret stay on the input;
  changes use `router.replace` with no full reload, reset `cursor`, and mark the form
  `aria-busy` while pending. Reset clears filters and cursor and returns focus to the first
  filter control, keeping the report outlet (and the stock `view` tab). WP19 later removed the
  report-outlet selector; report scope now follows the sidebar's active outlet.
- Geometry: the field row is a top-aligned flex layout with no fixed empty tracks. Each visual
  row fills the toolbar width, the date pair is one unit, a lone search fills the row, and the
  only gaps are the normal 12 px field gaps. Units and their 40 px controls share one top edge
  within 1 px per row, so a search hint hangs below without pushing its control up; Reset is
  top-aligned with the first control row. Verified at **390×844**, **768×1024**, **1024×768**,
  **1440×900**, and **640×450** (200% reflow), light and dark; fields never overlap or exceed
  the toolbar, and `documentElement`/`body` `scrollWidth` stay within the viewport. Tables keep their keyboard-focusable horizontal scroll container.
- `e2e/wp13-index-filter-bar.spec.ts` **19/19**: eight viewport/theme one-card geometry passes
  over 13 routes, two 200% reflow passes, and focused tests for debounce/focus/Enter, select/
  checkbox/date auto-apply, Reset, cursor reset with a decodable synthetic cursor, pagination
  filter preservation (21 customers bulk-created through the existing outlet API, then the
  visible “Muat berikutnya” href clicked and asserted to keep `q=`), back/forward restoring the
  bucket field from the URL, initial-URL retention for transactions (status, payment status,
  both dates, cursor cleared) and reports (outlet, dates, includeVoid), and a delayed-RSC race
  (first `q=` request held 1.2 s, input cleared, final URL/table converge to unfiltered while
  the field stays empty and focused). Existing WP2 customers/inventory, WP3 transactions, WP4
  purchasing, and WP5 report filter interactions now use auto-apply and Enter instead of the
  removed Apply button.
- Eight screenshots (transactions and daily-sales at 390/1440, light/dark) were captured outside
  the repository for Founder visual review; not committed.
- Full aggregate on a fresh disposable PostgreSQL 17: Playwright **87/87** (79 existing + 8
  new WP13 tests); typecheck, lint, format check, UI guard 0 violations, and the 10/10 guard
  fixtures passed. No threshold or rule was suppressed. Lighthouse was not rerun (no colour or
  token change); the A11Y-5 `heading-order` residual and the open dark-contrast/screen-reader/
  320 px items are unchanged.

### 1.10 WP19 sidebar-only report scope and stock/revenue inset (2026-12-10)

- Branch `fix/wp19-report-visual-outlet-scope`, base `ec78fbb`; disposable PostgreSQL 17 with
  synthetic global-setup fixtures only. No API, schema, domain, payment, stock, mobile, POS,
  settings, dashboard, dependency, or `components/ui/**` change.
- The six report/aging routes expose no report-outlet select and no consolidated mode. Guards,
  queries, tables, tabs, cursor links, and export hrefs use the sidebar's active outlet; legacy
  `?outletId=` URLs redirect to the clean URL. A sidebar outlet switch changes the daily-sales
  row and the export `outletId`. Owner/Admin/Cashier/Mechanic RBAC and the frozen API
  consolidated scope are unchanged.
- `/reports/stock`: both summary tiles sit outside the single `index-list-card`; the
  `Stok saat ini`/`Pergerakan` segmented control is attached inside the card header with
  `aria-current` and a filled active state; the filter bar and body share a 16 px inset, tables
  are full-bleed with flattened frames, and the filter row has no empty track before Reset at
  390/768/1024/1440. `/reports/revenue` uses the same filter/body inset, borderless tables, and
  consistent section spacing. No horizontal overflow at those widths in light or dark.
- `e2e/wp5-reports.spec.ts` **5/5** adds the six-route no-selector check, legacy-param cleanup,
  active-outlet export scope, sidebar-switch row/export change, stock stat/tab/gap/inset geometry,
  and revenue inset/nested-frame checks at four widths. `e2e/wp4-payables-aging.spec.ts` **1/1**
  and `e2e/wp13-index-filter-bar.spec.ts` **19/19** pass with the updated legacy-param and
  stock-view-reset expectations.
- Full aggregate on a fresh disposable PostgreSQL 17: Playwright **88/88**; typecheck, lint,
  format check, UI guard 0 violations, and the 10/10 guard fixtures passed. Lighthouse was not
  rerun (no colour or token change); the A11Y-5 `heading-order` residual and the open
  dark-contrast/screen-reader/320 px items are unchanged.
- Twelve review screenshots (stock, revenue, aging at 390/1440, light/dark) were captured outside
  the repository; not committed.

### 1.11 WP20 dashboard performance-first re-audit (2026-12-10)

- Branch `feat/wp20-dashboard-performance-template`, base `958e454`; disposable PostgreSQL 17
  dev server with synthetic global-setup fixtures only. No colour or token change, so Lighthouse
  was not rerun; the WP8/WP9 dark-contrast limitation remains.
- `/dashboard` now has one visible `h1`, a compact subtitle and date/period line; the marketing
  banner, outlet context/detail panels, and foundation card are gone, and the active outlet name
  exists only in the sidebar switch. Heading order is `h1` → `h2 Ringkasan hari ini` → `h3` card
  titles. The KPI grid is 1/2/4 columns at 390/768/1440.
- The 7-day trend is an inline SVG with `role="img"`, `<title>`/`<desc>`, and an `sr-only`
  list of every day's revenue and transaction count. Composition bars are `aria-hidden`; their
  visible percentage text carries the value. All operational links are named (“Lihat stok”,
  “Lihat aging”, report links) and no fake delta badge is rendered.
- Playwright asserts no banner/outlet-detail/foundation text, role restrictions (Mechanic has no
  `Rp`/payables, Cashier has no composition/aging), live sidebar-switch data, and zero page-level
  horizontal overflow at 390/768/1024/1440 in light and dark. Measured layout: KPI 1/2/4 columns
  with the shared 12 px gap; performance grid CSS tracks 1/2/3 with 24 px gaps, and visible
  performance cards are 1 at 390, 2 at 768/1024, and 3 at 1440. Trend and composition are
  full-width at md; aging+recent are the md pair; at xl trend+composition and aging+recent form
  the two rows; low-stock is full-width. 1 px card-header border; the inline trend chart is at
  least 160 px at 390, 208 px at 768/1024, and 280 px when flex-filled at 1440.
- At 390/768/1024/1440 light and dark the spec measures every performance card: the gap from the
  card's last content block to the card bottom is ≤25 px (24 px card padding + 1 px border),
  cards in the same row end within 1.5 px, and the grid has no page band under its last row.
  Composition filters zero payment methods/lines when positives exist. The empty layout is
  covered in the owner layout test; a real sparse Bandung scenario (two unpaid labour-only
  transactions → one active composition row) asserts the active rows/list reach the footer
  within ≤25 px and the 1440 grid still shows three columns; the dense full-suite run measures
  535/535 for trend/composition with active rows to footer 0.
- Targeted dashboard/shell spec **11/11**; full Playwright **89/89** on a fresh disposable
  PostgreSQL 17. Ten review screenshots (390/768/1024/1440 dense and 1440 sparse, light/dark)
  were captured outside the repository; not committed. No threshold or rule was suppressed.

### 1.12 WP21 POS inline order flow re-audit (2026-12-10)

- Branch `feat/wp21-pos-inline-order-flow`, base `2a2b387`; disposable PostgreSQL 17 dev server
  with synthetic global-setup fixtures only. No colour, token, API, schema, domain, payment,
  stock, mobile, or `components/ui/**` change. Lighthouse was not rerun (no colour change); the
  WP8/WP9 dark-contrast limitation remains.
- The POS topbar no longer contains a search input: the only “Cari katalog” field sits in the
  catalogue header beside the Sparepart/Jasa tabs and keeps the same `query`/`setQuery`
  workspace state, `aria-describedby` hint, Enter/typing behaviour, and `label` association.
  The topbar is a single flex row (brand/POS `h1`; outlet switch + date from `lg`; cart
  indicator, Backoffice link, user menu) at 390/768/1024/1440 with no page-level overflow.
- Customer/vehicle selection is inline in the order panel: `CustomerVehiclePicker`
  `variant="inline"` renders the search field, inline results list (accessible name “Hasil
  pencarian pelanggan”), loading/empty/error states, selected-customer card with “Ganti
  pelanggan”, and the vehicle Select; no Dialog, Sheet, Popover, or overlay is used for this
  step. Clearing the customer returns keyboard focus to the search field. The default
  `popover` variant and its API remain for other pages.
- “Detail transaksi” is an always-visible section: transaction discount (Owner/Admin), discount
  reason Select when the discount is >0, odometer, and notes render without a disclosure,
  dropdown, or summary; the line-item `LineDetailDialog` is unchanged. Cashier still sees no
  discount/override controls and no price/discount override fields.
- Playwright asserts zero `details` elements and zero customer/vehicle dialogs on `/pos`,
  one visible catalogue search with none inside `banner`, inline customer search results,
  always-visible detail fields, and no horizontal overflow at 390/768/1440 in light and dark.
  Targeted run: `wp9-pos` **6/6**, `wp3-transactions` **8/8**, `wp3-payments-void` **3/3**,
  `wp9-services` **4/4** — **21/21**. Full Playwright **89/89** on a fresh disposable
  PostgreSQL 17. Typecheck, lint, format check, and UI guard 0 violations + 10/10 fixtures are
  green. Five review screenshots (POS 390/1440 × light/dark plus the 390 inline customer
  results) were captured outside the repository; not committed. No threshold or rule was
  suppressed.

### 1.13 WP22 Workshop Ledger dashboard and POS re-audit (2026-12-10)

- Branch `feat/wp22-workshop-ledger-redesign`, base `20ffc6b`; disposable PostgreSQL 17 dev
  server with synthetic global-setup fixtures only. No API, schema, domain, payment, stock,
  mobile, dependency, or `components/ui/**` change. Lighthouse was not rerun; the WP8/WP9
  dark-contrast and screen-reader limitations remain.
- New token surfaces only: `--paper` / `--paper-foreground` (`40 30% 98%` / `222 47% 11%` light;
  `222 40% 9%` / `210 40% 98%` dark) mapped as `bg-paper` / `text-paper-foreground`. Browser-computed
  WCAG contrast on the rendered paper surfaces: light paper `rgb(251,250,248)` — 17.13:1 primary
  text, 6.35:1 muted text, 4.65:1 amber section index/DRAF stamp; dark paper `rgb(14,19,32)` —
  17.72:1 primary text, 8.93:1 muted text, 9.62:1 amber index/DRAF. On the ink hero, the amount is
  17.41:1 and the muted ledger line 8.77:1 in both themes. These are manual browser computations,
  not a Lighthouse colour audit.
- `/dashboard` has exactly one visible `h1`, one ink “Penjualan hari ini” hero, a real
  “Perlu perhatian” rail, one combined “Arus uang” trend/composition surface, a ruled
  “Aktivitas” list, and stacked payables/stock cards. There is no four-equal-KPI row and no
  `[data-slot='stat-card']` on the page. DOM order is hero → attention → money flow → activity →
  payables → low stock at every width, so tab order never reaches payables before money/activity.
  At 390 the ledger is one column; at 768/1024 hero, attention, money, and activity fill both
  tracks, then payables/low stock pair (Cashier stock spans the row); at 1440 CSS placement puts
  attention/payables/low stock in the 4/12 right rail while money/activity stay at 8/12. The E2E
  geometry check measures DOM order, the 8/4 width ratio (≤0.02 tolerance), 1/2/2 left-track
  counts, row fill (≤2 px), compact rail cards (last content → card bottom ≤25.5 px), and the
  right-rail container with payables→stock gap 24 px (23.5–24.5).
- Role behaviour remains deny-by-default: Owner/Admin see trend + composition + activity + aging
  + stock; Cashier sees the hero, stock attention, trend, activity, and stock with no payables or
  composition; Mechanic sees only the non-financial “Pekerjaan hari ini” hero and work list, and
  `main` contains no `Rp`. Empty outlets show one neutral attention line, explicit empty chart /
  activity / payables / stock states, and no fabricated deltas.
- `/pos` keeps one 48 px catalogue search in the catalogue header (zero in the topbar), segmented
  Sparepart/Jasa tabs, a real item count, and cards with category icon, mono SKU, price, and a
  thin stock meter; services show “Jasa” and no meter. The catalogue is one compact row per item
  below 640, two columns at 640–1023, and three at 1024+; add controls measure ≥44 px. The order
  panel is a paper “Tiket servis” with `DRAF`, outlet, numbered sections 1 Pelanggan / 2 Kendaraan
  / 3 Pekerjaan & part / 4 Rincian, inline customer results, a vehicle Select disabled until a
  customer exists, ruled line rows (the effective unit price, including an overridden part price,
  matches the totals), and always-visible discount/reason/odometer/notes. `CustomerVehiclePicker`
  is ticket-only; its dead popover/inline variants were removed, so no Dialog/Sheet/Popover is
  used for customer or vehicle selection (the line-detail Dialog remains). The ink topbar is
  56 px at 390/768 and 64 px from `lg`, with a compact brand mark at 390. The ticket is 380–404 px
  wide at 1440; below `lg` the bottom bar reads `Keranjang · n item · total` (`Keranjang · 0 item`
  with no dangling dash when empty) and opens the same ticket in a full-height Sheet with focus
  returned on close.
- Keyboard/ARIA checks retained: Sparepart/Jasa tabs accept focus and `ArrowRight`; add controls
  have unique “Tambah {name} ke keranjang” names; the quantity steppers, line detail, remove, and
  Bayar controls are named; the mobile Sheet is named “Tiket servis” and returns focus to the cart
  bar; the dashboard sparkline is `aria-hidden` with adjacent textual totals, while the main trend
  SVG keeps `role="img"` plus `<title>`/`<desc>` and the visually hidden per-day list.
- Targeted Playwright on the final code: `wp9-pos` **6/6**, `wp15-dashboard-stats-primary-buttons`
  **5/5**, `wp9-shell` **6/6**, `wp22-workshop-ledger` **3/3** — **20/20**. Full aggregate on a
  clean disposable PostgreSQL 17: **92/92**. Unit **127/127**; typecheck, lint, format check,
  `ui:guard` 0 violations + 10/10 fixtures, and the production web build are green. 22
  screenshots (dashboard and POS at 390/768/1024/1440 light/dark, POS empty/filled ticket and
  390 Sheet, empty-outlet dashboard/POS) were captured after the final edits outside the
  repository; not committed. No threshold or rule was suppressed.

## 2. Lighthouse accessibility (QA-observed)

| Page | Score | Residual |
|---|---:|---|
| `/login` | 1.00 | — |
| `/dashboard` | 1.00 | — |
| `/transactions` | 1.00 | — |
| `/transactions/22e6fcea-d633-416e-9495-322ff6a0d73c` | 0.98 | `heading-order` |
| `/purchasing/purchase-orders` | 1.00 | — |
| `/purchasing/payables` | 1.00 | — |
| `/reports` | 0.98 | `heading-order` |
| `/settings/outlets` | 1.00 | — |

QA-2 reran all eight URLs after the A11Y-1–A11Y-4 fixes with the same Lighthouse 12.8.2 method
(light mode, mobile emulation, Owner cookie; 2026-12-07T18:44:15Z) and observed the same scores,
with `/settings/outlets` improved from **0.95 → 1.00**. `aria-valid-attr-value` no longer fails
on any audited URL because every Tabs trigger’s `aria-controls` now resolves. All eight URLs met
the threshold; findings were not suppressed. The only remaining score loss is `heading-order`
(A11Y-5, P3): `CardTitle` renders `h3` under an `h1` on `/reports` and
`/transactions/<id>`. QA-2’s fresh seed produced its own detail id
(`/transactions/73409b93-af70-4d69-a543-2b1b35be3694`); the audited template and score are the
same.

## 3. Manual checks

| ID | Check | Result | Observed evidence |
|---|---|---|---|
| M1 | Owner session and health | **PASS** | Health 200; Owner login 200; session cookie `Secure` + `HttpOnly` + `SameSite=Lax`; `/api/v1/me` 200 |
| M2 | Login keyboard order + visible focus | **PASS** | Email → Password → Show password → Submit; programmatic focus order and labels observed |
| M3 | Skip link and main landmark | **PASS** | First `Tab` focused **“Lewati ke konten utama”**; `Enter` focused `main#main-content` |
| M4 | Landmarks and headings | **PASS** | Every audited page: one `main`, one `h1`, at least one `nav` at 1440 and 390, light and dark |
| M5 | Accessible names | **PASS** | 0 unlabeled visible interactive nodes on all audited pages at both widths and both themes |
| M6 | Table semantics | **PASS** | Visible data tables have a non-empty caption, all `th` `scope="col"`, and a named `role="region"` scroll container (“Tabel yang dapat digulir”). Hidden print tables are excluded |
| M7 | Dialog (field form) | **PASS** | “Outlet baru” dialog: role `dialog`, accessible name “Outlet baru”, focus moved inside to `#outlet-code`, `Escape` closed it and returned focus to the “Outlet baru” trigger (`document.activeElement` = trigger `BUTTON`, not `BODY`; QA-2) |
| M8 | AlertDialog | **PASS** | “Nonaktifkan supplier” opens `role="alertdialog"`; initial focus is the cancel `BUTTON` inside the dialog, 25 consecutive `Tab` presses stayed inside `[role="alertdialog"]`, and `Escape` returned focus to the trigger. The dialog was not confirmed, so the synthetic supplier stayed active |
| M9 | Select keyboard | **PASS** | Payables status combobox opens a 5-option listbox, keyboard selection updates the visible trigger and the named native `select` (`all` → `unpaid` for “Belum dibayar”) |
| M10 | Tabs keyboard | **PASS** | Settings tabs expose 3 `role="tab"` triggers with `aria-current="page"`; `ArrowRight` moved focus and activated `/settings/staff`, then `/settings/mechanics`; `Enter` kept the active route |
| M11 | Command/picker | **PASS** | Customer search popover exposes a named listbox (“Suggestions”) with one matching `role="option"`; no raw result buttons |
| M12 | Mobile Sheet | **PASS** | At 390 the navigation trigger opens a named Sheet dialog, focus moved inside, `Escape` closed it and returned focus to the header `SidebarTrigger` (`data-sidebar="trigger"`, accessible name “Buka atau tutup navigasi”; QA-2) |
| M13 | 1440/390 page overflow | **PASS** | No page-level horizontal overflow on any audited page in light or dark; tables scroll inside their named region |
| M14 | Dark mode structure | **PASS** (contrast **OPEN**) | Theme item set `dark` and persisted; same landmarks, labels, and zero page overflow at both widths. Contrast was not measured |
| M15 | 200% reflow | **PASS** | At 640×450, `/transactions` and `/pos` had `scrollWidth = clientWidth = 640`; no clipped critical control |
| M16 | Sidebar keyboard and persistence | **PASS** | Trigger collapsed the desktop sidebar; reload kept `data-state="collapsed"`; `Ctrl+B` expanded it |
| M17 | Outlet switch and RBAC navigation | **PASS** (covered by the aggregate Playwright suite) | Owner outlet form, role-filtered navigation, and cross-outlet `404` were exercised by the WP2/WP3/WP4/WP5 suites |
| M18 | TeamSwitcher | **PASS** | “Ganti outlet” opens `data-side="right"` at 1440/1024/768 and `data-side="bottom"` in the 390 Sheet, both `data-align="start"`, `sideOffset=4`, width matching the trigger; the trigger exposes `aria-haspopup="menu"`/`aria-expanded`, a `Building2` tile and `ChevronsUpDown`; exactly one `aria-checked="true"` outlet with a single check indicator and a `Building2` item icon; keyboard and pointer selection redirect, pending disables repeat selection, and `Escape` returns focus; no `Select`/“Terapkan outlet” remains |
| M19 | NavUser | **PASS** | Desktop menu `data-side="right"`; 390 menu `data-side="bottom"` (`align="end"`; Radix may flip to top when the footer has no room); “Ganti tema terang atau gelap” and sign-out items; `Escape` returns focus |
| M20 | Dashboard banner | **PASS** | Page `h1` precedes banner `h2`; “Transaksi baru”/“Lihat laporan” have distinct accessible names; 390 single-column and 1440 two-column; light and dark; no page-level overflow; banner image has empty `alt` |
| M21 | POS split-pane | **PASS** | Catalogue heading `h2` precedes cart region; Sparepart/Jasa card-grid tabs with `ArrowRight`; add buttons named “Tambah {name} ke keranjang” and ≥44 px; cards render 2 columns at 390 and 4 at 1440; catalogue stacks before cart at 390 and the checkout rail is `position: sticky` at 1440; light and dark; no horizontal overflow |
| M22 | unDraw assets | **PASS** | Eight local `/illustrations/*` responses 200; decorative images expose empty `alt`; **zero external requests to `undraw.co`** during the audit |
| M23 | Shared index filter bar | **PASS** | 13 routes: one `form[role="search"]`/Card, 1/2/3/4 field tracks at 390/768/1024/1440 and one column at 640 (200% reflow), 40 px labelled controls, no field overlap or page overflow, footer Apply/Reset right-aligned at ≥640 and stacked at 390, focus ring visible, checkbox label toggles the filter; Apply changes the query and Reset returns to the declared href |

### Keyboard order observed

| Surface | Order |
|---|---|
| `/login` | Email → Password → Show password → Submit |
| `/dashboard` | Skip link → Ganti outlet → Dashboard → Transactions → Customers → Inventory → Sales report links |
| `/settings/outlets` | Outlet → Staf → Mekanik → Jasa tabs; `ArrowRight` activates the next tab |

> **WP14 supersession (2026-12-09):** the WP8/WP9 rows above record the build before WP14. WP14
> removed the in-page settings Tabs; the current settings contract (zero tabs, sidebar
> `aria-current="page"` at 390/1440) is re-audited in §1.6. Inventory Tabs remain unchanged.

## 4. Evidence commands

```sh
# Lighthouse (per URL, Owner cookie supplied via --extra-headers)
lighthouse "http://localhost:8090/dashboard" \
  --only-categories=accessibility --output=json --output-path=lh/dashboard.json \
  --extra-headers '{"Cookie":"<owner session cookie>"}'

# Manual Playwright audit (temporary scripts under /tmp, not in the repository)
node /tmp/wp8-a11y/manual-a11y.mjs   # QA-1 structural/keyboard audit
node /tmp/wp8-qa2/verify-a11y.mjs    # QA-2 focus/ARIA re-verification (13 checks)
```

The manual script asserted overflow, heading/main/nav counts, unlabeled controls, visible-table
captions/scopes/regions, dialog/alertdialog/sheet open/close, Select and Tabs keyboard behavior,
the Command picker, and the 200% reflow. It reported `FAILS: none` for those structural checks.
QA-2’s script independently asserted focus entry/return for DialogShell, the mobile Sheet and
`ConfirmActionDialog`, 25-press `Tab` containment, and `aria-controls` resolution on all five
Tabs routes; it reported **13/13 passed**.

## 5. Findings

### Resolved and re-verified by QA-2

| ID | Was | Fix under test | QA-2 evidence on the production build |
|---|---|---|---|
| A11Y-1 | P2 | `DialogShell` remembers the last focused control outside the dialog and restores it in `onCloseAutoFocus` | “Outlet baru”: open focus `#outlet-code` inside `[role=dialog]`; after `Escape` focus is the trigger `BUTTON` (“Outlet baru”), not `BODY` |
| A11Y-2 | P2 | Pinned sidebar Sheet restores focus to the header `SidebarTrigger` in `onCloseAutoFocus` | At 390×844: Sheet opens with focus inside; after `Escape` focus is the header trigger `BUTTON` with `data-sidebar="trigger"` and accessible name “Buka atau tutup navigasi” |
| A11Y-3 | P2 | `ConfirmActionDialog` uses `AlertDialogTrigger` and `AlertDialogCancel asChild` around the local cancel `Button` | “Nonaktifkan supplier”: initial focus is the cancel `BUTTON` inside `[role=alertdialog]`; 25 consecutive `Tab` presses never left the dialog; `Escape` returned focus to the trigger |
| A11Y-4 | P2 | Settings and inventory Tabs render one `forceMount` `TabsContent` per route value, so every trigger’s `aria-controls` resolves | `/settings/outlets`, `/settings/staff`, `/settings/mechanics`, `/inventory?view=katalog`, `/inventory?view=stok`: every `[role=tab]` `aria-controls` resolves to an element; Lighthouse `/settings/outlets` rose **0.95 → 1.00** and `aria-valid-attr-value` no longer fails |

> **WP14 supersession (2026-12-09):** the settings half of A11Y-4 no longer applies because the
> in-page settings Tabs were removed. The inventory Tabs retain the `forceMount` fix; the settings
> sidebar link is the only settings navigation (§1.6).

No open P2 accessibility findings remain.

### Open / accepted residuals (P3)

| ID | Severity | Finding | Status / evidence |
|---|---|---|---|
| A11Y-5 | **P3** | `CardTitle` renders `h3` directly under the page `h1`, so Lighthouse reports `heading-order` on `/reports` and `/transactions/<id>` (0.98); `/dashboard` is 1.00 after the WP9 banner `h2`. Best-practice rule, threshold met | **Open / accepted.** QA-2 Lighthouse reproduces `/reports` and transaction detail (“Penjualan Harian”, “Baris transaksi”); not suppressed. The WP9 re-audit (2026-12-08) measured `/dashboard` 1.00 after the banner `h2` fixed the prior h1→h3 order; only `/reports` and transaction detail remain 0.98. |
| A11Y-6 | P3 | Radix Select logged “Select is changing from uncontrolled to controlled” during the QA-1 Playwright run | **Not reproduced in QA-2.** 0 occurrences across the clean full 35-test Playwright gate (337.9 s) and the focused 13-check run. The A11Y fix pass did not change any Select source, so this is recorded as no longer observed, not as a root-cause fix |
| A11Y-7 | P3 | The pinned sidebar Sheet keeps an English `sr-only` `SheetTitle` “Sidebar”; localizing it would edit official source | **Documented residual** in `docs/design/ui-library.md` → Known residuals. Not user-visible; the trigger’s own accessible name is localized |

The previous A11Y-1–A11Y-3 focus regressions against the WP7 native-dialog baseline (M7 in the
WP7 audit) are closed by the QA-2 evidence above.

## 6. Open coverage items

These are **not** reported as passed:

| Item | Status | Note |
|---|---|---|
| Dark-mode colour contrast | **OPEN** | Lighthouse contrast evidence is light-mode only; no contrast analyser was run |
| Screen-reader walkthrough | **OPEN** | No NVDA/JAWS/TalkBack/VoiceOver session was run |
| 320 CSS px / 400% reflow | **OPEN** | The 200% probe passed; 400% and 320 px were not run |
| HTTPS transport | **OPEN for this run** | The WP8 audit used Caddy HTTP on localhost; WP7 recorded HTTPS evidence. Cookie flags remained `Secure`/`HttpOnly` |
| Android app accessibility | **OUT OF SCOPE** | This audit covers the web back office only |
| `heading-order` residuals | **OPEN / accepted residual** | Best-practice rule, not suppressed; scores remain ≥ 0.90 (A11Y-5) |
| English `sr-only` Sheet title | **OPEN / documented residual** | Pinned official source; not user-visible (A11Y-7) |

## 7. Explicit limitations

- Dark-mode contrast was not measured by Lighthouse and was not measured with a contrast
  analyser in this audit. Do not read “dark mode PASS” as a contrast pass.
- Automated DOM/AX inspection and keyboard events do not replace a screen-reader session.
- The 200% check used the equivalent CSS viewport (640×450), not browser chrome zoom controls.
- No manual audit can prove full WCAG 2.1 AA conformance. Report subpages beyond the eight
  Lighthouse URLs were not exhaustively enumerated.
- The previous WP7 audit remains the record for the pre-WP8 build; its native-dialog evidence no
  longer describes this build.

## 8. Conclusion

**Lighthouse threshold met:** 8/8 URLs scored ≥ 0.90 with no rule suppression
(`/settings/outlets` now **1.00**). Structural landmarks, labels, table semantics,
Select/Tabs/Command keyboard operation, 1440/390 overflow, dark structure, and 200% reflow
passed in the tested scope.

**P2 clean:** the dialog and mobile-Sheet focus returns (A11Y-1, A11Y-2), the AlertDialog
initial-focus/`Tab` trap (A11Y-3), and the invalid Tabs `aria-controls` reference (A11Y-4) were
fixed and independently re-verified on the production build by QA-2. Remaining residuals are P3:
`heading-order` (A11Y-5, accepted) and the English `sr-only` Sheet title (A11Y-7, documented).
The Select console warning (A11Y-6) was not reproduced in the clean gate. WP7’s open items
(dark contrast, screen reader, 320/400%) remain open.

**WP9 re-audit:** Lighthouse remained **8/8 ≥ 0.90** and **35/35** manual checks passed for the
TeamSwitcher, NavUser, dashboard banner, POS split-pane (390/1440, light/dark), and unDraw asset
usage; no external `undraw.co` request was observed. No new P2 finding was raised. The only score
loss remains the accepted `heading-order` 0.98 residual on `/reports` and transaction detail (A11Y-5; dashboard 1.00 after banner `h2`); dark-mode contrast and
screen-reader walkthrough remain unmeasured.
