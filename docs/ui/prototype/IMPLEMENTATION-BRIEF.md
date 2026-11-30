# Implementation brief — Meja v6 (mobile + web)

**Status:** founder-approved direction, 2026-11-30. This is a brief, not production code. The prototype phase is closed; implementation starts only after a new Orca task is opened from this brief.

**Founder decisions recorded**
- Visual direction: **v6 dark structural frame** (deep petrol frame, paper canvas, job strip, dark amount hero, receipt summary band, dark orders header only).
- Phone summary density: **1 column below 480 px**; 2×2 at 480–1199; 4-up at ≥1200. This is the 12-digit-safe tradeoff.
- Next step: **write and execute the mobile + web implementation brief**.
- Component/icon stack: **ADR-0003 spike-first** — test React Native Reusables + NativeWind on Expo 58 / RN 0.88 / React 19.3; if it passes, adopt Option A; otherwise Option B (Reusables pattern + `@rn-primitives` + the existing typed token theme). **Lucide React Native** stays the only product icon family; no SF Symbols, Material Symbols, or second icon set.

**Delivery class:** `sensitive` (payment, receipt, offline queue, printer, RBAC-adjacent surfaces). Required gates: focused tests, `reviewer`, `security-reviewer`, `completion-auditor`, `bash scripts/check.sh`; run `scripts/ci-local.sh` only if CI-relevant paths change. No production deploy, no migrations, no dependency install beyond the approved spike.

## 1. Goal

Apply the approved Meja v6 design system and navigation/flow to the real Expo mobile app and the Next.js back-office without changing business rules: integer-rupiah money, split payments, server-authoritative stock, idempotency, offline outbox, outlet scoping, RBAC, audit, PII masking, and ESC/POS printing.

Non-goals: new API endpoints, schema changes, tax/discount logic changes, auth changes, new paid services, TalkBack certification, 80 mm hardware certification, real-device printing proof (reported `NOT VERIFIED` if no device).

## 2. Source of truth

| Artifact | Path |
|---|---|
| Direction, flows, screen specs, parity matrix | `docs/ui/cross-platform-redesign.md` |
| Research and competitor sources | `docs/ui/research/cross-platform-pos-redesign-2026-11-30.md` |
| ADR-0003 component/icon evaluation | `docs/adr/0003-mobile-component-framework.md` |
| Normative design system | `docs/ui/DESIGN.md` |
| State matrix | `docs/ui/state-matrix.md` |
| Static prototype and evidence | `docs/ui/prototype/**` |
| Existing work packages | `docs/plan/work-packages.md` |

The prototype is evidence, not a dependency. The implementation must not import from `docs/ui/prototype/`.

## 3. Design contract

### 3.1 Tokens

Reuse `packages/design-tokens`; add only the v6 semantic aliases below, with light/dark values and contrast evidence. No component-local hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| `surface.frame` | `#0B3B37` | `#082B28` | Phone header, tablet rail, web sidebar, dark hero/band |
| `surface.canvas` | `#EDEFE9` | `#0F1514` | App background |
| `surface.sheet` | `#FFFFFF` | `#18201F` | Cards, paper, tables |
| `text.on-frame` | `#F4F8F5` | `#F4F8F5` | Primary text on frame |
| `text.muted-on-frame` | `#A9C3BE` | `#A9C3BE` | Secondary text on frame |
| `accent.teal` | `#0F766E` | `#2DD4BF` | Primary action, focus |
| `border.subtle` | `#D8DED8` | `#2A3432` | Dividers |
| `danger` | `#B3261E` | `#F2B8B5` | Destructive, overdue |

Typography: Inter for UI, IBM Plex Mono for plate/receipt numbers. Scale: page title 28/36, section 18/24, body 14/20, label 12/16, caption 11/16, money hero `clamp(28px, 8.5vw, 34px)` (mobile) / 34 px (tablet/web). No display font added unless the founder approves a licensing change.

Radii: 8/12/16/20. Elevation: two-layer shadow on paper tiles; no gradient hero. Motion: 120–180 ms ease-out for sheets/bars; respect reduced motion.

### 3.2 Responsive contract

| Surface | <480 | 480–599 | 600–767 | 768–1023 | 1024–1199 | ≥1200 |
|---|---|---|---|---|---|---|
| Phone shell | 5 tabs | 5 tabs | tablet rail | rail | rail | rail |
| Summary strips | 1-column | 2×2 | 2×2 | 2×2 | 2×2 | 4-up |
| Sale layout | cards + cart bar/sheet | cards + cart bar/sheet | rail + cards + cart bar/sheet | rail + cards + right cart 340 | same | same; 3-column cards |
| Web sidebar | off-canvas | off-canvas | off-canvas | off-canvas | 248 px | 248 px |
| Web table | stacked | stacked | stacked | table | table | table |

Touch targets: mobile/tablet ≥48×48 dp; web ≥44×44 px. Focus ring 2 px teal on frame and sheet. Body text ≥4.5:1; icons/focus ≥3:1. All screens must survive 12-digit money (`Rp 999.999.999.999`) without wrap/clip; the 1-column summary below 480 is the approved answer.

### 3.3 Icons and components

- Lucide React Native only; icon size 18/20/24; never emoji as product icon.
- Web keeps copied shadcn/ui primitives in `apps/web/components/ui/` and the MIT notice.
- Mobile primitives live under `apps/mobile/src/ui/` (owned, typed, token-driven): `Screen`, `FrameHeader`, `TabBar`, `Rail`, `Sheet`, `Money`, `Plate`, `StatusPill`, `SummaryStrip`, `ProductTile`, `CartBar`, `ActionBar`, `NumericKeypad`, `EmptyState`, `ErrorState`, `Skeleton`.
- If the NativeWind spike passes, the same primitive APIs may use `className` internally; screens must not depend on Tailwind class strings. If it fails, keep the current `StyleSheet`/token theme.

## 4. Work packages

Two file-disjoint tracks; one integration owner merges. Each package stops at a verifiable slice.

### WP-A — Tokens and primitives (foundation)

- Files: `packages/design-tokens/**`, `apps/mobile/src/ui/**`, `apps/web/components/ui/**`, `apps/web/app/globals.css` (or the existing token entry), tests under each workspace.
- Add the v6 aliases, light/dark mapping, contrast unit tests, and the primitive inventory above.
- Acceptance: tokens typecheck; contrast pairs ≥4.5/3.0; no raw hex in primitives; mobile unit render tests; web DOM tests.
- Do not restyle screens yet.

### WP-B — Mobile shell, navigation, Beranda, Stok, Lainnya

- Files: `apps/mobile/app/(tabs)/_layout.tsx`, `apps/mobile/app/(tabs)/index.tsx`, `stok.tsx`, `lainnya.tsx`, `apps/mobile/src/ui/**`, related tests.
- Five tabs: Beranda, Pesanan, Jual (center), Stok, Lainnya. Beranda carries summary, action list, and menu grid (Pelanggan, Kendaraan, Laporan, Log audit, Pengguna, Outlet, Pengaturan, Printer & sinkron). Tablet rail carries all menus at ≥600.
- Preserve session/outlet/sync chips and the offline banner. No route renames that break deep links; add redirects only if a route must move, and test them.
- Acceptance: 360/390/412 phone and 600/768/1024 tablet; 12-digit summary safe; no page-level horizontal overflow; 48 dp targets; loading/empty/error/offline states; TalkBack labels present (device run `NOT VERIFIED` if absent).

### WP-C — Mobile Jual, cart, payment, receipt

- Files: `apps/mobile/app/jual/**`, `apps/mobile/app/(tabs)/pesanan.tsx`, `apps/mobile/app/pesanan/[id].tsx`, `apps/mobile/src/components/NumericKeypad.tsx`, `apps/mobile/src/ui/**`, `apps/mobile/src/printing/**` (wiring only), related tests.
- Sale: product/service cards with 2-line name, price, add affordance; tablet ≥768 left cards/right cart 340; phone cart bar + bottom sheet. Keep offline labels and provisional stock.
- Payment: job strip (plate/customer/vehicle), dark amount hero with `Sisa tagihan`, `Uang diterima`, `Kembalian`; method control; quick amounts; keypad; fixed action bar. Do not change money math, split-payment rules, idempotency, or outbox writes.
- Receipt: dark summary band above white paper; print/share/PDF actions reachable at 390; printer failure sheet unchanged in behavior.
- Acceptance: 360/390/412 phone, 600/768/1024 tablet; 12-digit hero and keypad clearance; normal and offline; conflict; payment success/failure; receipt 58/80 mm preview; mobile unit/RNTL; no money-logic diff.
- Real device: `adb devices`; only a `device` state; no emulator. If absent, report `NOT VERIFIED`.

### WP-D — Web shell, Transaksi, detail, form, Stok, Laporan

- Files: `apps/web/app/(back-office)/**`, `apps/web/components/back-office/**`, `apps/web/components/orders/**`, `apps/web/components/forms/**`, `apps/web/app/globals.css`, related tests.
- Shell: 248 px deep-petrol sidebar ≥1024; off-canvas <1024; 56 px top bar; outlet chip.
- Transaksi: operational strip (4-up ≥1200, 2×2 480–1199, 1-column <480); filters; ruled table with dark header **only on the orders table**; stacked records <768; no duplicate summary in panel head.
- Detail/form: light sunken table headers; totals and summary; no business logic changes.
- Laporan/Stok: 1-column summary <480; 2×2 480–1199; 4-up ≥1200; charts/tables unchanged in data; CSV export behavior unchanged.
- Acceptance: 320/390/768/1024/1440; 12-digit values; no page overflow; keyboard/focus; loading/empty/error; CSV BOM/headers unchanged; web e2e.

### WP-E — Verification and handover

- Regenerate screenshots for the implemented app (not the prototype) at the device classes above; store under `docs/STATUS.md` evidence rules, not in the git tree if policy says outside.
- Run `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e:web`, `npm run build`, `bash scripts/check.sh`; mobile workspace typecheck/lint/unit.
- Run `reviewer`, `security-reviewer`, `completion-auditor`.
- Real device: `adb devices`; install debug build; verify launch/login/five tabs/sale/offline/conflict/payment/receipt; printer and TalkBack only if hardware/person available, else `NOT VERIFIED`.
- Update `docs/STATUS.md` with exact commands and observed counts; no fabricated evidence.

## 5. Acceptance criteria (Given/When/Then)

1. **Navigation** — Given a signed-in cashier, when the app opens, then Beranda shows today's summary, action list, and menu grid; the five tabs are reachable; tablet ≥600 shows the rail; no destination is unreachable.
2. **Sale** — Given a product and a labor line, when added on phone/tablet, then the cart bar/panel shows the correct integer total; offline shows the provisional label; the outbox writes exactly one pending sale.
3. **Payment** — Given a 12-digit amount, when the payment screen opens at 360, then the received value is one line, the keypad clears the action bar, and `Bayar` is reachable; no money math changes.
4. **Receipt** — Given a successful payment, when the receipt opens at 390, then the dark summary band, paper, print/share/PDF actions are reachable; printer failure remains an explicit error.
5. **Web orders** — Given 30 orders, when the list renders at 1440/768/320, then the ops strip has one summary (no panel-head duplicate), the dark header appears only on the orders table, and rows stack at 320 without page overflow.
6. **Reports** — Given a 12-digit total, when the report renders at 320/1024/1440, then the summary is 1-column/2×2/4-up respectively and no value clips; CSV output is byte-identical in structure to the current contract.
7. **RBAC/outlet** — Given a cross-outlet request, when attempted, then the server denies and audits; hiding a control is cosmetic only.
8. **PII** — Given a customer list, when rendered, then the phone is masked; the full number appears only on the single-record edit read.
9. **Offline** — Given no network, when a sale is paid, then it queues with an idempotency key; reconnect syncs once; a conflict is surfaced, never silently resolved.
10. **Verification** — Given the final candidate, when gates run, then every command in §WP-E is green and exact outputs are recorded; TalkBack/80 mm/real-device gaps are explicitly `NOT VERIFIED`.

## 6. Risks and mitigations

| Risk | Mitigation |
|---|---|
| NativeWind not compatible with Expo 58 / RN 0.88 | Spike first; keep Option B; no screen depends on Tailwind classes. |
| Icon/vector bundle growth | Lucide only; tree-shake; measure APK/JS delta in the spike. |
| Dark frame contrast/fatigue | Frame only on structure; orders dark header only; measured 4.84/5.76 minimum. |
| 1-column summary feels tall at 390 | Approved tradeoff for 12-digit safety; revisit only with founder. |
| Payment UI misrepresents money | Display-only diff; reviewer/security-reviewer verify no math change; golden receipt tests. |
| Offline/outbox regression | Existing idempotency/outbox tests must stay green; no schema change. |
| Printer behavior regression | Receipt wiring only; ESC/POS encoder untouched; failure paths tested; 80 mm `NOT VERIFIED` without hardware. |
| TalkBack/real-device gap | Label controls; run device checks when available; report honestly. |

## 7. Sequence

1. Open a new Orca task from this brief; branch `feat/meja-v6-implementation`.
2. WP-A tokens/primitives + NativeWind spike (throwaway branch, record result).
3. WP-B mobile shell/Beranda; then WP-C sale/payment/receipt.
4. WP-D web shell/orders/detail/form/reports/inventory.
5. WP-E verification, reviewer/security/completion gates, exact evidence.
6. Founder reviews diff; no push/deploy without founder.

## 8. Definition of done

- All ten acceptance criteria pass on the real app, not the prototype.
- `bash scripts/check.sh` green; mobile workspace typecheck/lint/unit green.
- Reviewer, security-reviewer, completion-auditor verdicts recorded.
- No new dependency without license inventory; no competitor asset; no secret; no PII in logs.
- Real-device and 80 mm/TalkBack checks either pass on hardware or are reported `NOT VERIFIED` with the reason.
- `docs/STATUS.md` updated with commands and observed outputs.
