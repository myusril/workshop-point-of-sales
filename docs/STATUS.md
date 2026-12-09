# Project Status — Workshop POS

| Field | Value |
|---|---|
| Date | 2026-12-09 |
| Phase | WP15 code/QA complete on `feat/wp15-dashboard-stats-primary-buttons` (base `e2054ce`; working tree, not committed); WP14/WP13/WP12 Founder visual review + merge pending; device/legal/remote decisions pending |
| Next gate | WP15/WP14/WP13/WP12 Founder visual review and merge; then reference-device 58/80/SC-02 sign-off; Buyer legal/retention and remote/deployment decisions |
| Buyer | Prospective workshop business; demo first, purchase optional |
| License | Proprietary; copyright transfers to Buyer at handover |
| Deployment | Single-tenant Docker Compose |

## 1. Current state

- npm-workspaces monorepo with Next.js 16 web/API, Expo SDK 58 Android shell (login, outlet context, SecureStore bearer client), shared contracts/domain/config packages.
- PostgreSQL 17 schema and baseline migration cover every ADR-0001 table, outlet-scoped uniques, and financial constraints.
- Better Auth email/password with Owner flag, outlet memberships, RBAC helpers, and a `404` cross-outlet contract.
- Docker Compose stack (`db`, `migrate`, `web`, `caddy`), health check, bootstrap/seed tooling, backup/restore, and license audit.
- WP1 evidence: `npm ci`, typecheck, lint, format check, unit 23/23, integration 5/5, web build, license audit, Playwright 3/3, mobile Jest 9/9, and Android Expo export (4,369 modules, 8.1 MB Hermes bytecode) green; Compose `/api/health` 200; bootstrap login + `/api/v1/me` 200, unauthenticated 401; demo seed 2 outlets/3 customers/3 vehicles/1 transaction, stock reconciliation 0.
- WP2 evidence: back-office shell plus customers/vehicles, global parts/per-outlet stock, staff/mechanic settings, and atomic `.xlsx` onboarding; 62 unit, 24 integration, 13 Playwright; 1,000-row import under 30 s; Owner-only outlet settings, mechanic name-only customer search, stock adjustment `409`; license audit green.
- WP3 evidence: sales core with labour/part/mixed final transactions, per-outlet invoice numbering, idempotent create/payment, DP/settlement, audited void/refund, history, and A4/thermal receipts; 79 unit, 47 integration, 24 Playwright; four shapes, 100 mixed + 10 voids reconciliation, 20 concurrent invoice numbers; one Founder-approved stock-check migration; `@react-pdf/renderer` 4.9.2 MIT; license audit green.
- WP4 evidence: outlet-scoped suppliers; final POs with per-outlet/month numbering; partial goods receiving with immutable `receipt` stock movements and PO status transitions; PO-linked supplier invoices/payables; partial supplier payments with idempotency and overpayment rejection; current/1–30/31–60/61–90/>90 aging; 99 unit, 74 integration, 30 Playwright; partial 4+6 → stock +10 with zero ledger variance, 20 concurrent PO numbers, over-receive/overpayment `422`; receipt number derived without a new document type; no schema migration/new dependency; license audit green.
- WP5 evidence: six role-scoped reports (daily sales, revenue by method/type, mechanic workload, stock, payables aging, void log) with Owner consolidated views; daily sales/payment reconciliation variance 0; void/include-void separation; ExcelJS formula-injection-safe exports with bounded ranges/rows and `report.export` audit; 120 unit, 97 integration, 35 Playwright; no schema migration/new dependency; license audit green.
- Better Auth telemetry is explicitly disabled (`telemetry.enabled: false`); no analytics, error tracking, or outbound telemetry is configured.
- [ADR-0002](adr/0002-mobile-stack-pins-and-permissive-license-allowlist.md) records the WP1 mobile stack pins (NativeWind 5.0.0-rc.2, react-native-css, lightningcss 1.30.1), the WP2 ExcelJS/Zlib amendment, and the permissive-license allowlist expansion; Founder ratification is requested at handover.
- [ADR-0003](adr/0003-bluetooth-classic-transport.md) replaces the WP6 thermal library with a Bluetooth Classic transport plus an in-repo ESC/POS builder. `react-native-thermal-printer` failed G0 at `jcenter()`/AGP; `react-native-bluetooth-classic@1.73.0-rc.17` was then evaluated and failed G0 at `BuildConfig` under AGP 9. The Founder-approved in-repo Kotlin RFCOMM fallback is implemented at `apps/mobile/modules/bluetooth-escpos`; no `node_modules` patch, no New Architecture change.
- WP6 evidence: mobile typecheck, lint, and format check green; Jest 73/73 (session/API error mapping, capability, draft/idempotency, payment overpay/tender, receipt 58/80, print/PDF adapters and hook state machines, printer settings, notes/odometer reset); `npm run mobile:export` green (8.6 MB Hermes Android bundle); `npm run mobile:prebuild` plus `:app:assembleDebug` `BUILD SUCCESSFUL` (universal and arm64-only); emulator API 36 runtime smoke: Expo module defined, Bluetooth permission granted, paired-device call resolved with 0 bonded devices (rejects/resolves, never hangs). QA P2 fix pass: `Pembayaran` receipt header, outlet-detail-gated printing, query-cache clear on outlet switch, notes/odometer reset, mechanic outlet picker, sticky save footer, native permission ordering + list timeout. No physical printer or reference-device demo has been run; the device checklist remains a Founder gate.
- WP7 evidence: aggregate gate (QA-2 final) 120 unit, 73 mobile, 105 integration (including 8 retention tests), 35 Playwright, production build, license audit + fixtures, 8.6 MB Android export; retention report-only twice byte-identical, no writes/PII, integrity/schema unchanged; backup/restore drill 96,444-byte dump in 2 s, restore 1 s, full backup→restore→smoke 9 s, 11-row fingerprint and five invariants identical/0, directory `0700`/file `0600`, 7+4 weekly; Lighthouse accessibility 8/8 ≥0.90 (dashboard/reports 0.98 heading-order residual, others 1.00; Lighthouse 12.8.2 / Chrome 158.0.8127.108); `npm audit --omit=dev` high/critical 0, 30 moderate documented in `docs/ops/security-review.md`; QA-1 found the Bash 3.2 encrypted-restore false success and the init readiness race; both fixed and QA-2 PASS.
- WP8 evidence (merged `caa9744`; commits `546e772` + `370c384`): official shadcn `new-york-v4` source for 24 components plus `use-mobile` (web manifest 25) and official gluestack-ui v5 source for 21 mobile files; UI guard 0 violations and 10/10 fixtures; QA-2 aggregate gate 120 unit, 79 mobile, 105 integration, 35 Playwright, production build, license audit + fixtures, 8.6 MB Android export; `mobile:prebuild` + `:app:assembleDebug` `BUILD SUCCESSFUL` (APK ~250,048,050 bytes); durable `e2e/wp8-ui-library.spec.ts` (5 tests) added in `370c384`; full Playwright 40/40 twice on the final code; default Link prefetch restored and the genuine `transactions/loading.tsx` boundary retained. The isolated WP3 loading assertion is a documented Next-dev timing flake (held/slow RSC cannot stream the fallback; assertion kept, not weakened); the 40-test full suite was not run inside the pre-spec QA-2 `scripts/check.sh`. Lighthouse 8/8 ≥0.90 (login/transactions/purchase-orders/payables/settings-outlets 1.00; dashboard/transaction-detail/reports 0.98 heading-order). QA-2 re-verified A11Y-1–A11Y-4 on a fresh disposable production stack: Dialog and mobile-Sheet Escape return focus to their triggers, AlertDialog starts focus on cancel and traps 25 Tab presses, every settings/inventory Tabs `aria-controls` resolves; no open P2. P3 residuals (`heading-order`, English `sr-only` Sheet title) documented in `docs/ops/accessibility-audit.md` §5. `npm audit --omit=dev` high/critical 0 (30 moderate, unchanged); no API/schema/contracts/domain change.
- WP9 evidence (branch `feat/wp9-ui-docs-parity-undraw`; working tree, not committed): shadcn `new-york-v4` docs Sidebar composition (`TeamSwitcher` bottom dropdown with checked active outlet, `NavUser` `right`/`bottom`, `SidebarTrigger` + `Separator` + `Breadcrumb`, no header outlet pill), dashboard hero banner, POS split-pane (now `/pos`) with parts/services catalogue and sticky checkout rail, and a minimal global `service_catalogue` (`0002` forward-only migration; Owner/Admin settings CRUD, audited; cashier read-only; no transaction FK). Eight vendored unDraw SVGs are bundled on web and generated as `SvgXml` on mobile, with `SOURCES.md` records and no external runtime request. QA observed 127 unit, 84 mobile, 115 integration, Playwright 51/51 (47 prior + 4 durable `e2e/wp9-services.spec.ts` tests), Lighthouse 8/8 ≥ 0.90, Android APK 250,048,050 B, license audit/notices green. Residuals: `heading-order` 0.98 on `/reports` and transaction detail (dashboard 1.00 after banner `h2`); WP8 P3 items (English `sr-only` Sheet title, unmeasured dark contrast/screen-reader/320 px reflow) remain.
- WP10 evidence (branch `feat/wp10-pos-page-cards`, base `6295667`; working tree, not committed): transaction creation moved to a dedicated `/pos` cashier page with its own metadata, POS nav item, breadcrumb, and no back-to-transactions arrow; `/transactions/new` is a 307 `location: /pos` route handler (a page-level `redirect()` streamed inside the authenticated layout and could answer 200, so the handler owns the status); all “Transaksi baru” links and service revalidation paths target `/pos`, while `/transactions` history/detail/payment are untouched. The left catalogue is now a shadcn Tabs Sparepart/Jasa card grid (2 columns at 390, 3 at md, 4 at xl, ≥44 px add buttons, Package/Wrench tiles, existing unDraw empty/no-result states) and the right checkout keeps the existing customer/vehicle, line editor, notes/odometer, totals, idempotency, stock/override, PPN, rounding, and RBAC behavior with a sticky desktop rail and mobile catalogue-then-cart order. Typecheck, lint, format check, UI guard 0 violations + 10/10 fixtures green; targeted Playwright 24/24 (`wp9-pos`, `wp3-transactions`, `wp3-payments-void`, `wp9-services`, `wp9-shell`) on disposable PostgreSQL 17, including the `/transactions/new` 307 redirect, 390/1440 light/dark card grid, 44 px add controls, and no horizontal overflow. No API/schema/domain/payment/stock/mobile change and no new dependency.
  - **Reference-only input:** the Dreamspos `food-pos/html/template/pos.html` template was consulted for POS information architecture and visual layout only; no HTML/CSS/JS/images were copied, no Bootstrap or template dependency was added, and no template assets are tracked. The app uses only the pinned shadcn/ui primitives and project tokens.
- WP12 evidence (branch `feat/wp12-pos-workspace-redesign`, base `36b840c`; working tree, not committed): `/pos` now renders a POS-specific shell without the backoffice Sidebar, breadcrumb, `PageHeader`, or demo banner. The compact topbar owns the brand/POS `h1`, outlet switcher (next `/pos`), date, one catalogue search, cart indicator, theme/user menu, and a secondary Backoffice link; the mobile menu is an accessible Sheet. The catalogue keeps Sparepart/Jasa tabs plus an in-stock filter and 2/3/4 card columns at 390/768/1440 with ≥44 px add controls. The right side is one order panel: compact customer/vehicle summary, line rows with steppers, line-detail dialog, transaction-details disclosure, sticky totals and a dominant Bayar action; mobile uses a sticky bottom cart bar and a full-height “Pesanan” Sheet. Server action, idempotency, PPN/rounding, stock override, discount validation, and RBAC/outlet isolation are unchanged. Verification: typecheck, lint, format, UI guard 0 violations + 10/10 fixtures, full Playwright **62/62** on a fresh disposable PostgreSQL 17, and the 101-check QA harness pass. QA rerun Lighthouse **8/8 ≥0.90** with `/pos` **1.00**; axe-core `label-content-name-mismatch` is 0 at 1440/390 after including visible text in the avatar/user-menu, outlet, and sticky-cart names. The customer dialog, line-detail dialog, and cart Sheet return focus to their opening trigger; the date stays visible at the 1024 `lg` breakpoint. Includes `/transactions/new` 307, outlet switch staying on `/pos`, cart Sheet, card add, line details, save/payment, and 390/768/1024/1440 light/dark. No API/schema/domain/payment/stock/mobile/service-catalogue change, no new dependency, and no reference asset copied. Founder screenshots: `/tmp/workshop-pos-wp12-pos-workspace/screens/` (temporary, not tracked).
- WP13 evidence (branch `feat/wp13-index-filter-layout`, base `e6deccc`; working tree, not committed): every index filter area now uses one shared `IndexFilterBar` composition (`FilterField`, `FilterSearchField`, `FilterSelectField`, `FilterDatePair`, `FilterCheckboxField`, `FilterActions`) with one `form[role="search"]` in a full-width Card, persistent labels, 40 px controls, 1/2/3/4 field tracks at 390/768/1024/1440, search spanning two tracks, and a footer with primary Apply plus ghost Reset. The old `auto-fit minmax(180px,1fr)`, `lg:grid-cols-[…_auto]`, and `self-end` checkbox grids were removed from transactions, customers, inventory catalogue/stock, purchasing suppliers/POs/payables/aging, and reports daily-sales/revenue/stock/void-log/mechanic-workload. GET query construction, reset hrefs, invalid-range messages, cursor reset, outlet scope/consolidation, and RBAC are unchanged; no API/schema/domain/payment/stock/mobile/new-dependency change. New `e2e/wp13-index-filter-bar.spec.ts` passes 11/11 (13 routes at 390/768/1024/1440 light/dark, 640×450 200% reflow light/dark, checkbox label toggle). Full Playwright 73/73 on a fresh disposable PostgreSQL 17; typecheck, lint, format check, UI guard 0 violations + 10/10 fixtures green; 78 filter-bar screenshots captured outside the repo for Founder visual review.
- WP14 evidence (branch `feat/wp14-remove-settings-tabs`, base `cabb06b`; working tree, not committed): removed the duplicate `SettingsNav` Tabs from the settings layout, deleted the component, and removed the dead `messages.settings.tabs.*` keys. `/settings/outlets`, `/settings/staff`, `/settings/mechanics`, and `/settings/services` render zero `role="tab"`/tablist elements; the sidebar Pengaturan group is their only navigation, with the current route’s link marked `aria-current="page"` at 390 and 1440, and `/settings` still redirects to `/settings/outlets`. RBAC, mobile Sheet, page headers, filters/tables, and direct routes are unchanged. `e2e/wp8-ui-library.spec.ts` now checks `aria-controls` on inventory only and asserts the sidebar-only settings contract. Targeted Playwright **18/18** (WP8 6, WP2 settings 4, WP11 index layout 8); full Playwright **74/74** on a fresh disposable PostgreSQL 17; typecheck, lint, format check, UI guard **0 violations + 10/10 fixtures** green; 16 settings screenshots (4 routes × 390/1440 × light/dark) captured outside the repository. No API/schema/domain/mobile/POS change and no new dependency.
- WP15 evidence (branch `feat/wp15-dashboard-stats-primary-buttons`, base `e2054ce`; working tree, not committed): `/dashboard` drops the visible `PageHeader`; one sr-only `h1` and the banner `h2` remain, followed by a shared `StatCard`/`StatGrid` summary at 1/2/4 columns (390/768/1440). Owner/Admin see Jakarta-today final sales, final transaction count, average ticket, and outstanding supplier payables; Cashier sees the financial trio plus low-stock count; Mechanic sees self labour-line count/quantity only, with no financial totals. Data comes from existing daily-sales, aging, stock, and mechanic-workload services with no API/schema/domain change. Light primary tokens are `28 90% 32%` with white foreground (browser-computed 6.08:1 resting, 4.95:1 hover); ring/sidebar tokens align and dark tokens are unchanged. New dashboard/contrast E2E 4/4 and full Playwright 78/78; the WP3 transactions loading-state E2E uses a test-only table lock while the streamed shell is visible, with no production change; four 390/1440 light/dark screenshots captured outside the repository for Founder review.
- WP16 evidence (branch `feat/wp16-outlet-switcher-direction-icon`, base `09d40c1`; working tree, not committed): `TeamSwitcher` opens its dropdown to the right on desktop (`data-side="right"`, `data-align="start"`, `sideOffset=4`, trigger-width menu) and to the bottom in the 390 Sheet; measured boxes stay inside the viewport at 390/768/1024/1440. The trigger uses a `Building2` tile and trailing `ChevronsUpDown` (spinner while pending); items use a decorative `Building2`, name, muted code, one checked indicator, and `aria-label` = outlet name. Keyboard open/Escape focus return, `aria-haspopup`/`aria-expanded`/`aria-busy`, pending disabled, `selectOutlet` route `next`, active outlet, role/Owner, mobile close, and no-outlet state are unchanged. Targeted Playwright 11/11 (`wp9-shell` 5/5, `wp9-pos` 6/6); full Playwright **79/79**; typecheck/lint/format and UI guard 0 + 10/10 green; 4 screenshots captured outside the repo. No API/schema/domain/mobile/dependency/`components/ui` change.
- Discovery decisions are locked (below). Any change requires a new ADR or an explicit Founder decision.

## 2. Locked product decisions

| Decision | Value |
|---|---|
| Tenancy | Single-tenant per Buyer; no SaaS multi-tenant |
| Buyer | One workshop business; demo, then optional purchase |
| Outlets | Multiple outlets per tenant; customers/vehicles isolated per outlet; parts catalogue global; stock per outlet; Owner consolidated |
| Core transaction | One service transaction; labour only, parts only, or mixed; final on save; no work-order workflow |
| Correction | Void with mandatory reason; invoice number retained; stock/payments reversed; Owner/Admin only; refund recorded for paid voids |
| Payment | Cash, transfer, static QRIS, debit/credit EDC; unpaid/DP/paid; overpayment rejected; no gateway |
| Tax | PPN configurable, default 11%; inclusive/exclusive; no e-Faktur |
| Mechanic | Optional per labour line; workload reports |
| Inventory | Global catalogue, per-outlet stock, immutable movements, low-stock, audited adjustment |
| Purchasing | Supplier PO, partial receiving, supplier invoice, partial payments, aging |
| Onboarding | Official `.xlsx` template: Pelanggan, Kendaraan, Sparepart; preview, validation, atomic apply, dedupe |
| Printing | Web 58/80 mm thermal + A4 PDF; Android Bluetooth ESC/POS; PDF fallback |
| Offline | Online-first; no offline transaction queue |
| Platforms | Web back office; Android operations app |
| Design | Light-first + dark; neutral slate + amber; Inter; unDraw; rebrandable tokens |
| Locale | Bahasa Indonesia, IDR, `Asia/Jakarta` |
| Privacy | Buyer as Controller from handover; zero hidden processors; synthetic-only demo/test data |
| License | Proprietary; permissive-only dependencies; zero GPL/AGPL/SSPL runtime libraries |

## 3. Work package roadmap

| WP | Scope | Status | Exit gate |
|---|---|---|---|
| WP0 | PRD, ADR, privacy, license inventory, AGENTS, STATUS, env, gitignore | **Done** | Docs reviewed; zero neutrality violations |
| WP1 | Monorepo, tooling, Docker Compose, DB schema/migrations, auth shell, health, seed skeleton, web + Android shell | **Done** | Aggregate gate green (incl. Android export); Compose health; bootstrap login; outlet-scope `404` test |
| WP2 | Outlets/users, customers, vehicles, mechanics, parts, stock, Excel import | **Done** | Import 1,000 rows; isolation matrix passes |
| WP3 | Service transactions, labour/parts lines, payments, receipt PDF/print, void, history | **Done** | Four transaction shapes; stock/void reconciliation |
| WP4 | Suppliers, PO, receiving, supplier invoices, payments, aging | **Done** | Partial receive + partial payment reconcile |
| WP5 | Web reports and exports | **Done** | Sales/payments variance 0; formula-injection-safe exports |
| WP6 | Android app: auth, transaction creation, history, Bluetooth printing | Done (code/QA); reference-device sign-off pending | Demo on reference device; PDF fallback |
| WP7 | Hardening, E2E, backup/restore drill, privacy review, license audit, handover pack | Done (code/QA); Founder/Buyer open gates | All success criteria; restore ≤ 30 min; zero violations |
| WP8 | Full UI-library compliance: official shadcn/ui web primitives and official gluestack-ui v5 mobile primitives; manifest guard | **Done (code/QA); Founder demo pending** | Guard 0 violations; all flows pass; Lighthouse 8/8 ≥0.90; no API/domain change |
| WP9 | shadcn/ui docs parity, dashboard banner, POS split-pane + service catalogue, unDraw web/mobile, docs/licence evidence | **Done (code/QA); Founder review + merge pending** | Playwright POS/settings green; Lighthouse 8/8; licence/notices; no scope diff |
| WP10 | Dedicated `/pos` cashier route, legacy redirect, card catalogue, POS nav/breadcrumb, E2E/docs | **Done (code/QA); merged `36b840c`** | `/transactions/new` 307 to `/pos`; card grid 2/3/4; existing transaction/POS specs green; typecheck/lint/format/UI guard green |
| WP12 | POS workspace redesign: POS shell/topbar, one catalogue search, large cards, single order panel, mobile cart Sheet, E2E/docs | **Done (code/QA); Founder review + merge pending** | `/pos` has no backoffice sidebar/breadcrumb/PageHeader/demo banner; outlet switch stays on `/pos`; 2/3/4 cards; sticky totals/Bayar; 390/768/1440 light/dark; existing transaction/payment specs green |
| WP13 | Shared index filter bar across transactions, customers, inventory, purchasing, and reports | **Done (code/QA); Founder review + merge pending** | One `form[role=search]`/Card composition; 1/2/3/4 field tracks; 40 px labelled controls; footer actions; query/reset/scope/RBAC unchanged; filter E2E 11/11; no API/schema/domain/new dependency |
| WP14 | Remove duplicate settings Tabs; sidebar-only settings navigation; tests/docs | **Done (code/QA); Founder review + merge pending** | Zero settings tabs; sidebar active link at 390/1440; `/settings` redirect and RBAC unchanged; targeted + full Playwright green; no API/schema/domain/mobile/POS change |
| WP15 | Dashboard stat summary; banner-first hierarchy; white primary buttons in light; tests/docs | **Done (code/QA); Founder review + merge pending** | One sr-only h1, no visible PageHeader; 1/2/4 stat columns; role-aware finance/no-finance metrics; primary white text ≥4.5:1; full Playwright 78/78; no API/schema/domain/mobile change |
| WP16 | Outlet switcher right on desktop/bottom mobile; Building2/chevron icons; tests/docs | **Done (code/QA); Founder review + merge pending** | Desktop right, mobile bottom, no clipping 390/768/1024/1440; icon trigger/items, one check; keyboard/focus/pending; full Playwright 79/79; no API/schema/domain/mobile change |

## 4. Quality gates

A Work Package is not done until the narrow checks and the aggregate gate pass after the final edit.

```bash
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run test:mobile
npm run test:integration
npm run test:e2e
npm run build
npm run license:audit
docker compose up -d
curl -fsS http://localhost:3000/api/health
scripts/backup.sh
scripts/restore.sh <backup-file>
```

WP1 must establish these scripts. Until a script exists, the gate is open — not waived.

## 5. Open decisions and blockers

| # | Decision | Owner | Impact | Default until decided |
|---|---|---|---|---|
| 1 | Legal entity and copyright line in `LICENSE` | Buyer/Founder | Handover legality | Neutral proprietary notice; complete at handover |
| 2 | Confirm retention: 10 years transactions, 5 years customer contact, 2 years audit | Buyer legal | Privacy/ops | Documented proposal; retention job in report-only mode |
| 3 | Buyer branding: name, logo, accent, receipt header/footer | Buyer | UI/assets | `Workshop POS`, neutral-amber tokens |
| 4 | Domain, TLS, hosting provider, offsite backup | Buyer | Deployment | Caddy automatic TLS if domain provided; no offsite |
| 5 | iOS Bluetooth funding | Buyer | Mobile scope | Android only |
| 6 | Formal DPIA | Buyer legal | Compliance | Screening finds no high-risk trigger |
| 7 | Permission matrix and cashier discount cap | Founder/Buyer | Controls | Matrix in PRD; cashier discount cap 5% with reason |
| 8 | Base image policy: Alpine OS components vs stricter minimal base | Buyer/ops | License compliance | Alpine with documented OS boundary |
| 9 | Buyer legal name in docs/notices | Buyer | Handover | Neutral, unnamed Buyer |
| 10 | Optional v1.1 scope: vehicle photos, barcode scan, automated service reminders | Buyer/Founder | Scope | Excluded from MVP; reassess after demo |
| 11 | Ratify ADR-0002 (NativeWind 5 RC/lightningcss pin and permissive-license allowlist expansion) | Founder | Governance/stack | Implemented and documented; ratification pending |
| 12 | Repository/remote ownership transfer | Founder | Handover | Personal `origin` remains until a Buyer-controlled URL exists |

## 6. Handover readiness checklist

- [ ] `LICENSE` carries the Buyer's legal entity and transfer terms.
- [x] Zero local paths, vendor/studio names, personal emails, private registries, or secrets in tracked files. The personal `origin` remote is a Founder transfer action (see §5), not a tracked leak.
- [x] `.omp/`, `.brief/`, `orca.yaml` are gitignored and absent from build/runtime.
- [x] `.env.example` uses placeholders only; production `.env` is not committed.
- [ ] `BETTER_AUTH_SECRET`, database passwords, bootstrap credentials, and mobile signing keys rotated/transferred.
- [ ] Demo data and demo accounts removed from production; seed refuses without the explicit flag.
- [x] No real personal data in seeds, tests, fixtures, screenshots, or docs.
- [x] `docs/product/personal-data.md` records Buyer as Controller and any optional processors.
- [x] Retention report-only job enabled (`npm run retention:report`); deletion/anonymisation pending Buyer legal confirmation.
- [x] Backup/restore drill completed and timed (9 s full smoke, ≤30 min); backup directory `0700`; offsite decision recorded as Buyer-owned.
- [x] `THIRD_PARTY_NOTICES.md` regenerated/linked; license audit green; generated notices present.
- [x] PRD, ADR, STATUS, README, AGENTS.md, security review, accessibility audit, backup/restore, retention, and handover docs current.
- [x] Cross-outlet authorization matrix green; mechanic PII restrictions green (115 integration + 51 Playwright: 47 prior + 4 durable settings tests; QA-2 pre-spec gate was 35).
- [ ] Mobile build reproducible locally; signing keys and build instructions handed over.
- [ ] Domain, DNS, TLS, and repository ownership transferred or re-created under Buyer control.

## 7. Known limitations

- WP6 code and QA are complete; the Founder reference-device demo (including 58/80 physical printing, paper-out/disconnect, SC-02) remains open. WP7 engineering gates are complete; Buyer legal/retention and remote/deployment decisions remain open.
- WP8 is code/QA complete and merged (`caa9744`). The isolated WP3 “Memuat transaksi…” assertion is a Next dev-server timing flake: a held/slow RSC response cannot stream the `loading.tsx` fallback, so the assertion is timing-dependent despite the genuine boundary and assertion being retained. Full Playwright is 40/40 twice on the final code; the pre-spec QA-2 aggregate gate ran 35 Playwright tests.
- WP8 P3 accessibility residuals: `heading-order` 0.98 on dashboard/transaction detail/reports; English `sr-only` Sheet title; dark-mode contrast, screen-reader session, and 320 px/400% reflow remain unmeasured.
- WP9 is code/QA complete on `feat/wp9-ui-docs-parity-undraw`; Founder visual review and merge remain. The `heading-order` 0.98 residual remains on `/reports` and transaction detail; `/dashboard` is 1.00 after the banner `h2` fixed the prior h1→h3 order; no suppression. The POS split-pane and service catalogue are verified by the WP9 Playwright specs, while WP8 P3 items (English `sr-only` Sheet title, unmeasured dark contrast/screen-reader/320 px reflow) remain open.
- Service-catalogue permission trade-off: an Admin in any outlet can edit the global service list (Founder-approved); every write is audited with no PII, cashier/mechanic are denied, and parts remain Owner-only. Risk entry: `docs/product/PRD.md` §5.2.
- Single-instance deployment; no high availability.
- Android-only Bluetooth printing; iOS deferred. Printing is paired-device-only, has no paper sensor, and is not proven on a physical printer yet.
- Synchronous Excel import limited to 10 MB / 5,000 rows per sheet.
- No email server: password resets are admin-managed.
- No customer self-service portal; data-subject requests are operator-handled.
- Base OS contains separate GPL/LGPL programs under their own licenses; application dependencies remain permissive-only. See the license inventory boundary note.
- License boundary: optional `@img/sharp-libvips-*` (LGPL-3.0-or-later) and build-time `lightningcss` (MPL-2.0) are outside the permissive allowlist but are excluded from the web standalone server bundle and the Android bundle; the runtime audit passes. Using either at runtime requires a Founder-approved ADR per `docs/ops/license-inventory.md` §1.5.
- NativeWind 5.0.0-rc.2 is pinned because gluestack-ui v5 requires NativeWind 5; the root `@expo/metro-config` override pins `lightningcss` 1.30.1 because 1.33.0 fails to parse NativeWind 5 CSS. Web keeps `lightningcss` 1.33.0. Do not remove the override without re-running the Android export.

## 8. Next action

Complete the WP15 and WP14 Founder visual reviews and merges first, then the WP13/WP12 reviews. Then run the reference-device checklist on a physical Android device with paired 58/80 mm ESC/POS printers, obtain Founder sign-off for physical print, paper-out/disconnect, and SC-02 timing, and complete the Buyer/Founder legal, retention, remote, domain/TLS, and signing-key handover decisions. No print capability is claimed until that demo is signed off.
