# Delivery Status — Workshop POS

| Field | Value |
|---|---|
| Product | Workshop POS (working name; buyer may rebrand) |
| Phase | WP9 merged; FR-071 branding wired (PR #11, `a7dab6e`); mobile router root fixed and verified on a real device (PR #12, `af371ef`); empty spare-part list explained as test-data contamination (PR #13, `da3f79d`), then a second cause found: a fresh install never fetched the catalog on an empty outbox, fixed and merged as PR #14 (`74e4141`, §7.22); offline sale/payment/sync verified on the real Infinix (§7.23); M3 handover verification open (printer/TalkBack, buyer credentials, signed manifest); multi-outlet independent data: P1 schema/constraints merged (PR #19, `98f9ce4`, §7.29), P2 development reset/reseed complete (§7.30), P3 read/write outlet scoping and denial matrix complete on this branch (§7.31), P3 active-outlet session re-pin residual closed (§7.32), P4 web active-outlet label/switch and page-scope UI complete on this branch (§7.33), P5 mobile outlet switch/cache isolation complete on `feat/p5-mobile-outlet-cache` (§7.34), P6 manual stock transfer complete on `feat/p6-stock-transfer` (§7.35); P7 per-outlet reports/exports complete on `feat-p7-outlet-reports` (§7.36) (`DEC-0025`, product direction approved 2026-11-29) |
| Date | 2026-11-30 |
| Code status | WP1–WP9 are merged to `main` (WP9 `98b17e0`, PR #10). WP9 adds encrypted backup/restore, handover evidence, WCAG 2.2 AA web sweep, third-party notices, and project-owned Bluetooth SPP ESC/POS transport. FR-071 branding is wired end to end: the saved name and logo render in the shell (expanded wordmark, 72 px collapsed rail, mobile top bar), the home heading and browser title, and the login card; every role can read branding while settings stay Owner-only. The mobile router root is fixed (PR #12, `af371ef`): provider modules moved to `src/providers`, `src/app` removed, and launch/login/four tabs verified on an Infinix X6882. The empty spare-part list was test-data contamination in the multi-outlet case, not a catalog/cache read defect (PR #13, `da3f79d`): an E2E-created outlet sorted before `Outlet Pusat` and had no products. It was not the whole story: a fresh install with an empty outbox never fetched the catalog because the cache refreshed only after an applied sale. The fix is merged as PR #14 (`74e4141`) and adds the bootstrap refresh, a re-read on cache change, retry copy, and a four-case regression test (§7.22). Offline sale/payment/sync was then verified on the real device (§7.23): local queue 1 with the server still at 0 orders, then automatic sync produced one `PAID` order, one payment, and one stock decrement 20→19. Real-device printing/TalkBack, APK measurements, production-sized restore, buyer credentials/signed manifest, and the remote CI run remain `NOT VERIFIED` |
| Next gate | Offline sale/payment/sync is verified on a real device; complete the conflict-resolution drill, printer/TalkBack/APK/cold-start checks, production-sized/off-host restore, buyer credentials/signed manifest; remote CI remains `NOT VERIFIED` until a runner is attached |
| Source of truth | `docs/product/PRD.md`, `docs/adr/0001-stack-and-architecture.md`, `docs/plan/work-packages.md` |

> **Honesty rule.** This page reports what exists and what has been verified. Documents are not proof that the product works. WP1 commands were executed on 2026-11-26 on branch `feat/wp1-walking-skeleton`, including the aggregate `scripts/check.sh` gate on a fresh development volume, and WP1 was merged to `main` as PR #1 (`a96ffcb`). WP2 (schema, migrations, seed, outlet-scoped query helpers) was merged to `main` as PR #2 (`88252dc`). WP3 (auth, RBAC, users, outlets) passed its focused gates and the aggregate gate, and was merged to `main` as PR #3 (`344de62`). WP4 (web shell, domain core, catalog, inventory) passed its focused checks and the aggregate gate and was merged to `main` as PR #4 (`cdf3036`); earlier tests are re-run by later aggregate gates. Anything not listed in §7 as verified is **NOT VERIFIED** — including WP6 until its full-suite gate result is recorded in §7.10. WP5 was merged to `main` as PR #5 (`8a2a550`).

---

## 1. Milestones

| Milestone | Scope | Exit criteria | Status |
|---|---|---|---|
| **M1 — Walking skeleton** | WP1: npm-workspaces monorepo, pinned Node, `.env.example`, Compose dev/prod, Postgres, Dockerfiles, `scripts/check.sh`, license report, health endpoint, minimal page/API | A fresh clone reaches a healthy web + database stack with standard Docker/Node tooling; `scripts/check.sh` exits 0; license report has no blocker | **Verified 2026-11-26 and merged to `main` as PR #1 (`a96ffcb`)** |
| **M2 — MVP** | WP2–WP8: schema/seed, auth/RBAC/outlets, catalog + stock ledger, customers/vehicles/history, mixed orders + payments + receipts, offline mobile POS + sync, reports/audit/export/settings, hardening gate | Every PRD story US-01–US-20 passes its acceptance criteria; offline/conflict, money, stock, and RBAC tests are green; no license blocker; WCAG 2.2 AA checks pass on agreed screens | **Complete for the implemented scope** — WP2 `88252dc`; WP3 `344de62`; WP4 `cdf3036`; WP5 `8a2a550`; WP6 `9f2fc8f`; WP6.1 `c8a38ec` (PR #7); WP7 `589418d` (PR #8); WP8 `c93acc3` (PR #9). WP8 focused checks in §7.15 and gate in §7.16 |
| **M3 — Handover-ready** | WP9: accessibility sign-off, backup/restore drill, fresh-clone deployment rehearsal, license re-audit, documentation and credential handover | `docs/ops/handover-checklist.md` is fully checked with captured evidence; restore drill meets RPO/RTO targets; buyer accepts the signed manifest | **In progress (WP9 merged as PR #10, `98b17e0`)** — encrypted backup/restore drill passed (RTO 6 s on the drill dataset); web axe sweep passed; fresh-clone + gate evidence in `docs/ops/handover-evidence.md` (local 256 s, CI mode 171 s); **FR-071 branding is wired** (shell, home heading and title, login card; verified by the FR-071 E2E suite); mobile launch/login/four tabs verified on Infinix X6882 (PR #12, `af371ef`); fresh-install catalog bootstrap verified with `BRK-001` (PR #14, `74e4141`); offline sale/payment/sync verified on the real device (queue → one PAID order, stock 20→19, §7.23); conflict-resolution drill, real-device printing/TalkBack, production-sized RTO, buyer credential transfer, and the signed manifest remain `NOT VERIFIED` |

---

## 2. Artifact status

| Artifact | Purpose | Status |
|---|---|---|
| `docs/product/PRD.md` | Buyer-facing requirements, 21 testable stories, business rules, NFRs, personal-data inventory | Draft for buyer review; revision 1.2-draft (2026-11-29) adds multi-outlet independent data (FR-072–FR-075, BR-013, US-21) and amends BR-006/BR-012. **No implementation of that revision exists** |
| `docs/ui/research/kickoff-2026-11-26.md` | Desk research, task flows, heuristics, accessibility risks | Draft; evidence and assumptions separated |
| `docs/marketing/competitors.md` | Cited Indonesian workshop POS landscape and positioning | Draft; vendor claims labeled, gaps marked `NOT VERIFIED` |
| `docs/adr/0001-stack-and-architecture.md` | Stack, data, auth, offline sync, deployment, cost range, rejected alternatives | Proposed |
| `docs/adr/0002-multi-outlet-independent-data.md` | Outlet-owned records, no central catalog, per-outlet history/reporting, manual transfer, migration options | Accepted 2026-11-29 (D-13–D-17 resolved); P1 schema delivered, P2 development reset/reseed executed, and P3 service-level read/write scoping implemented on `feat/p3-outlet-scope` (§7.29–§7.31); P4 web active-outlet UI implemented on `feat/p4-web-outlet-ui` (§7.33); P5 implemented on `feat/p5-mobile-outlet-cache` (§7.34); P6 implemented on `feat/p6-stock-transfer` (§7.35); P7 implemented on `feat-p7-outlet-reports` (§7.36); no backfill required because no real data exists |
| `docs/ops/license-inventory.md` | Dependency/license/transferability evidence | Re-audited in WP9 (2026-11-28): report exit 0, no disallowed runtime license, no new dependency; Expo-CLI `lightningcss` build-only exception and `node-forge` BSD-3-Clause alternative stand; Epson SDK remains `REVIEW` and is not installed |
| `docs/ops/backup-runbook.md` | Buyer-facing encrypted backup, off-host copy, restore, rollback, key custody, RPO/RTO and drill record | Delivered in WP9; drill passed 2026-11-28 (110,928-byte encrypted dump, no plaintext at rest, HMAC + checksum verified, restore + health in 6 s on the drill dataset) |
| `docs/ops/handover-evidence.md` | Executed checklist evidence: command, result, evidence path, `NOT VERIFIED` items | Delivered in WP9; every executed item has a result; buyer/account/hardware items remain explicitly open |
| `docs/ui/a11y-audit.md` | Final WCAG 2.2 AA + keyboard/contrast + Bahasa + mobile touch/TalkBack record | Delivered in WP9; web axe sweep passed; real-device mobile TalkBack remains `NOT VERIFIED`, while 58 mm printing was piloted on 2026-11-30 (§7.37) |
| `THIRD_PARTY_NOTICES.md` | Shipped third-party attribution | Delivered in WP9: shadcn/ui MIT, Lucide ISC + Feather MIT, Inter and IBM Plex Mono OFL, caniuse-lite CC-BY-4.0 attribution |
| `docs/product/personal-data.md` | Buyer-as-Controller obligations and engineering controls | Draft; counsel review required |
| `docs/ui/DESIGN.md`, `state-matrix.md`, `tokens.json` | Original clean-room design system shared by web and mobile | Draft for review; WP4 generates `packages/design-tokens` and renders the back-office shell/catalog/inventory; WP5 composes the same shell/components for customers, vehicles, and history; WP6 adds the order list, counter sale, order detail, payment sheet, and paper-white receipt preview/print pages |
| `docs/plan/work-packages.md` | Delivered WP1–WP9 record, owned paths, dependencies, acceptance gates, PRD traceability, and the current P1–P7 multi-outlet plan | WP1–WP9 delivered; business-wide plate/history wording marked superseded by ADR-0002/PRD 1.2-draft; the file itself still labels P1–P7 not started, while this page records P1 delivered, P2 executed, P3 implemented on `feat/p3-outlet-scope` (§7.29–§7.31), P4 web UI implemented on `feat/p4-web-outlet-ui` (§7.33), P5 implemented on `feat/p5-mobile-outlet-cache` (§7.34), P6 implemented on `feat/p6-stock-transfer` (§7.35); the file itself still labels P1–P7 not started, while this page records P7 implemented on `feat-p7-outlet-reports` (§7.36) |
| `docs/ops/handover-checklist.md` | Seller pre-delivery verification and evidence checklist | Executed in WP9; results and `NOT VERIFIED` items in `docs/ops/handover-evidence.md`; buyer/account/hardware items remain open |
| `docs/ops/decision-policy.md` | Tier 1/2/3 decision authority for the buyer's team | Draft; `DEC-0001`–`DEC-0025` recorded. `DEC-0025` (2026-11-29, Tier 3, Founder) approves outlet-scoped operational data; the decision file still says implementation not started, while this page records P1/P2 delivered, P3 implemented on `feat/p3-outlet-scope` (§7.29–§7.31), and P4 web UI implemented on `feat/p4-web-outlet-ui` (§7.33), P5 implemented on `feat/p5-mobile-outlet-cache` (§7.34), P6 implemented on `feat/p6-stock-transfer` (§7.35). The decision file itself still says implementation not started; this page records P7 implemented on `feat-p7-outlet-reports` (§7.36) |
| `README.md`, `AGENTS.md` | Buyer setup guide and engineering rules | README carries the verified setup/gate/CI commands, hook install, real-device-only mobile path, backup enablement, licence/privacy pointers, and no internal paths; AGENTS.md records WP1–WP9 merged, CI/hooks, backup/RPO convention, generic ESC/POS transport (Epson SDK still `REVIEW`), and the optional-tooling keep decision |
| `apps/mobile/` | Expo Android app + local SQLite cache/outbox + Jest/RNTL suite | WP7 (`589418d`) plus WP9 direct printing: project-owned Bluetooth SPP module, printer picker, 86 mobile unit tests green, Android debug build compiled. `fix/mobile-router-root` (§7.20) moves the provider/runtime modules to `src/providers`, adds the route-root guard (88 tests / 13 suites), and verifies launch, Owner login, and the four tabs on a real Infinix X6882; real-device printing/TalkBack `NOT VERIFIED` |
| `.omp/`, `orca.yaml`, `.worktreeinclude`, `AGENTS.md` | Optional development aids | Founder decision 2026-11-28: keep as optional tooling; README states they may be deleted without affecting the product; `.brief/` stays untracked |

---

## 3. License and transferability status

| Item | Status | Action |
|---|---|---|
| Original product code | MIT (repository `LICENSE`) | Keep copyright notice; confirm seller identity at handover |
| Runtime dependencies | MIT / Apache-2.0 / ISC / BSD / PostgreSQL License only | Lockfile report added in WP1; re-run in WP9 |
| Optional `sharp` / `@img/sharp-libvips-*` (Next.js image optimization) | **REVIEW — not shipped** | Image optimization is disabled; the Dockerfile removes both paths and fails the build if they reappear. `scripts/license-report.sh` reports them as optional and image-excluded. Re-check after any Next.js upgrade |
| `lightningcss` and `axe-core` (MPL-2.0, build/lint-only) | **REVIEW — build/lint-only** | `lightningcss` is reached through Tailwind during build; `axe-core` is used by the ESLint accessibility plugin. No MPL source or binary is copied into the runtime image |
| `caniuse-lite` (CC-BY-4.0 browser data) | REVIEW — attribution only | Build-time data; attribution is recorded in `docs/ops/license-inventory.md` and pinned in `scripts/license-report.mjs` |
| Ecme Next template (ThemeForest) | **Not transferable for this package** | Excluded; clean-room visual language only. Do not copy source, demo assets, or brand assets |
| Epson ePOS SDK (via thermal printer wrapper) | **REVIEW — not installed** | The app implements an ESC/POS encoder and a `PrinterTransport` seam; no `react-native-esc-pos-printer` dependency ships. Buyer counsel must confirm redistribution terms before any Epson SDK is added; PDF/share and the project-owned SPP transport ship regardless |
| Direct ESC/POS Bluetooth transport (WP9) | **Project-owned MIT code, no new dependency** | `apps/mobile/modules/escpos-bluetooth` uses Android `BluetoothSocket`/SPP and writes the existing ESC/POS bytes; no vendor SDK, no Epson terms, no lockfile change. Scanning/pairing stays in Android Settings |
| Docker Desktop | Informational | Production hosts should use Docker Engine on Linux; Desktop licensing is separate |
| Maestro Studio / Cloud | Not included | CLI only, if adopted; do not add commercial tiers to cost assumptions |
| shadcn/ui (web components) | MIT, copied source | MIT notice shipped in `THIRD_PARTY_NOTICES.md`; listed in the license inventory |
| Lucide icons | ISC + Feather-derived MIT | ISC and Feather MIT notices shipped in `THIRD_PARTY_NOTICES.md` |
| Inter font | OFL-1.1 | Bundled in the Android app via `@expo-google-fonts/inter`; OFL notice shipped in `THIRD_PARTY_NOTICES.md` |
| IBM Plex Mono font | OFL-1.1 | Bundled via `@expo-google-fonts/ibm-plex-mono`; used for receipt numerals; OFL notice shipped in `THIRD_PARTY_NOTICES.md` |
| Expo CLI build toolchain (`lightningcss` MPL-2.0, `node-forge` BSD-3-Clause OR GPL-2.0) | **Build-only, founder-approved 2026-11-27** | Pulled by `expo` → `@expo/cli`; not bundled into the APK. The license report selects the BSD-3-Clause alternative for `node-forge` and records `lightningcss` as an Expo-CLI build-time exception |
| Illustrations, logo, sample data | Must be original or licensed | No template or stock assets without an inventory entry |

**Rule:** a new dependency or asset is not accepted until it has a verified SPDX license and a transferability status in `docs/ops/license-inventory.md`.

---

## 4. Privacy status

- The **buyer is the Data Controller** after handover; the implementer is a processor during the build.
- Personal data includes staff accounts, customer contact data, plate/VIN linked to a person, payment references, service history, and audit records.
- Engineering controls are specified: server-side RBAC, outlet isolation, hashed credentials, no PII in logs, encrypted transport, encrypted backups, append-only audit, export/anonymization tooling.
- **Counsel required:** lawful basis, privacy notice, retention duration, deletion-vs-bookkeeping conflict, breach notification timelines, cross-border transfer, and any registration duty.
- If the buyer chooses managed hosting or any third-party processor, a processor agreement and transfer assessment are required before go-live.

---

## 5. Open decisions

### Buyer/product decisions (from PRD §8.3)

| ID | Decision | Recommendation |
|---|---|---|
| D-1 | Tax rounding convention | Half-up to the nearest rupiah; confirm with tax counsel |
| D-2 | Cashier discount cap default | 0%; Admin/Owner approval is audited |
| D-3 | Hosting model and region | Buyer-hosted in Indonesia if ops capacity exists; otherwise managed with a DPA |
| D-4 | Receipt numbering | Per-outlet sequential with buyer-set prefix |
| D-5 | Plate uniqueness scope | **Resolved 2026-11-29 — unique per outlet**; the same plate may exist independently at each outlet (PRD BR-006). Migration of existing business-wide rows is D-13 |
| D-6 | Deletion semantics | Anonymize personal fields, preserve financial/audit records per counsel |
| D-7 | Product name and branding | Buyer-owned; keep the working name until rebrand |
| D-8 | Retention duration | 10 years until counsel confirms |
| D-9 | Certified printer models | Protocol-generic ESC/POS over Bluetooth SPP now; publish a tested-model list after the buyer's pilot. No model is certified in this delivery |
| D-10 | Support/warranty terms | Commercial contract, not a product requirement |
| D-11 | Payment correction before `PAID` | Allow audited Admin/Owner correction; post-`PAID` remains whole-order void only |
| D-12 | Cycle count in MVP | Include if monthly counts are expected; otherwise defer and use stock adjustments |
| D-13 | Migration of existing customer/vehicle rows | **Resolved 2026-11-29 — reset/reseed; no backfill.** No real or staging data exists; the dev database may be reset. M1 split remains a contingency if non-empty data appears (ADR-0002 §7.2) |
| D-14 | Destination product for a manual transfer | **Resolved 2026-11-29 — block.** Require an existing active destination product; no auto-create |
| D-15 | Manual transfer authorization/approval | **Resolved 2026-11-29 — one step.** Owner/Admin creates and posts with mandatory reason and audit; no second approver in MVP |
| D-16 | Access to a deactivated outlet's historical data | **Resolved 2026-11-29 — Owner-only read** for reporting, DSR, and transfer-out; hidden from Cashier/Mechanic and mobile starts; no new order/stock-in/transfer-in |
| D-17 | Cross-outlet data-subject locator | **Resolved 2026-11-29 — no locator in MVP.** Owner searches outlet by outlet and records evidence; a later counts-only locator would need a new decision |

### Commercial and handover decisions

| Topic | Why it is open |
|---|---|
| Commercial structure | Outright source sale, source license, or license plus support retainer changes the license and support obligations |
| Target buyer | Single-outlet owner-operator versus multi-outlet group changes onboarding and deployment assumptions |
| Template treatment | Confirm clean-room exclusion, or obtain written permission from the template author for the intended transfer; the default is exclusion |
| Managed hosting | Adds a processor relationship, recurring cost, and a DPA; self-hosting avoids it but requires buyer ops capacity |
| Publishable claims | Competitor comparison claims must be re-checked against the delivered build before publication |
| Keep or strip `.omp/`, `orca.yaml`, `.worktreeinclude` | Buyer preference at final handover; the product must run without them |

### Decisions recorded during WP9 (2026-11-28)

| Topic | Decision | Consequence |
|---|---|---|
| AI-ready tooling at handover (`AGENTS.md`, `.omp/`, `orca.yaml`, `.worktreeinclude`) | **Keep as optional developer tooling** | README states they are not runtime dependencies and may be deleted without affecting the product; `.brief/` stays untracked; buyer may still strip them at delivery |
| Thermal printing | **Ship direct generic ESC/POS now** (`native_now`) | Project-owned Bluetooth SPP module for 58/80 mm, multi-brand; no Epson SDK; share/PDF fallback remains. Real-device printing is `NOT VERIFIED` until a hardware pilot |
| Buyer logo/branding | **Use the existing env/static path** | No schema or upload change in WP9; `logo_path`/URL remains the buyer-configured path |

### Decision recorded 2026-11-29 — multi-outlet independent data (documentation only)

| Topic | Decision | Status / consequence |
|---|---|---|
| Data scope | All operational data is outlet-scoped, including customers, vehicles, and vehicle history (FD-1) | **P1 implemented; P2 reset/reseed complete; P3 service scoping implemented (§7.29–§7.31).** Customers/vehicles carry `outlet_id NOT NULL` and same-outlet composite FKs; the disposable development database is on the new shape. Customer/vehicle/order/history/report/CSV service reads and writes now require the session's active outlet. P4 web presentation is implemented (§7.33); P5 mobile is not started. D-13 resolved: no real data, so implementation reset/reseeds rather than backfills |
| Reporting | Per outlet only; no consolidated all-outlet report (FD-2) | **P7 implemented (§7.36).** PRD FR-075, US-21 AC21.6; ADR-0002. Every report page/title/panel/filter names one active outlet; every report and ledger CSV filename and header identifies it; no consolidated control/total remains |
| Stock transfer | Manual inter-outlet transfer is the only cross-outlet operation, authorized and audited (FD-3) | **Documented only.** PRD BR-013, FR-073. No transfer table, API, UI, ledger type, or test exists |
| Mobile outlet behavior | Keep first-active-outlet start; no picker, no remembered outlet (FD-4) | **Documented only.** Current behavior already matches the start rule; cache reset/pending-queue rules are requirements, not verified changes |
| Plate uniqueness (BR-006 / D-5) | Changed from business-wide to **per outlet**; same plate may exist at several outlets | **P1 implemented in schema/migration** (`vehicles_outlet_id_normalized_plate_unique`); §7.29. P2 reset/reseeded the development database onto the new shape (§7.30). M1 split remains contingency only |
| Vehicle history (BR-012) | Changed from business-wide for Owner/Admin to **outlet-scoped for every role** | **P3 implemented (§7.31).** `getVehicleHistory` resolves the vehicle and orders inside the active outlet; Owner/Admin switch outlets instead of reading business-wide. A requested other outlet is audited and denied. No backfill needed |
| Denial and cache controls | Cross-outlet denials must be indistinguishable from "not found", rate-limited, and Owner-visible; mobile outlet caches are purged on disk, not hidden | **P3 service side implemented (§7.31).** Direct foreign customer/vehicle/order ids answer the same `NOT_FOUND` body as absent ids; denials are audited without other-outlet PII; repeated denials per actor/action return a generic `429` from the audit-log read path. Mobile cache purge (P5) is still a requirement |
| Deactivated outlet and DSR locator | D-16 resolved: Owner-only read. D-17 resolved: no locator in MVP; outlet-by-outlet DSR search with evidence | **Documented only.** No deactivation or locator behavior exists; no code changed |

**Not done by the P0 record:** schema, migration/backfill, API, UI, transfer workflow, mobile cache change, report change, tests, or production action. **Update 2026-11-29:** `docs/plan/work-packages.md` marks the WP1–WP9 business-wide plate/history wording as superseded and carries the P1–P7 plan; **P1 schema/constraints is now implemented and verified on the disposable test database (§7.29)**. **Update 2026-11-29 (P2):** the disposable development database was backed up, reset, migrated through `0004`, and reseeded with outlet-owned fixtures; evidence in §7.30. **Update 2026-11-29 (P3):** service-level active-outlet scoping, non-disclosing denial, audit, and throttle are implemented on `feat/p3-outlet-scope` with a two-outlet matrix; evidence in §7.31. P4–P7 remain **not started**.

**Decision log.** `DEC-0025` is recorded in `docs/ops/decision-policy.md` §7 (summary table and detailed entry): Tier 3, decider Founder, approver Founder, status **approved** for product direction. P1 (schema and constraints) is delivered as code with focused and aggregate-gate evidence in §7.29; P2 (development reset/reseed) was executed under an approved **sensitive** brief with evidence in §7.30. P3 implementation is on `feat/p3-outlet-scope` with evidence in §7.31; P4 web presentation is implemented on `feat/p4-web-outlet-ui` with evidence in §7.33; P5 mobile cache isolation is implemented on `feat/p5-mobile-outlet-cache` (§7.34); P6 manual transfer is implemented on `feat/p6-stock-transfer` (§7.35); P7 per-outlet reports/exports is implemented on `feat-p7-outlet-reports` (§7.36).

**Contradiction scan (2026-11-29).** Current requirement docs were checked for business-wide plate uniqueness and Owner/Admin business-wide vehicle history. No unlabeled contradiction remains in the three docs owned by this task: `docs/plan/work-packages.md` marks the WP2/WP5 delivered wording as superseded, and this page with PRD 1.2-draft/ADR-0002 states the per-outlet rule. Residual stale wording outside this task's owned paths is recorded in the risk row "Stale business-wide wording…" and must be revised by those owners before the phase that touches the wording (P1 already enforced the new rule at the database boundary); `AGENTS.md` is explicitly out of scope.


---

## 6. Risks

| Risk | Impact | Mitigation | Owner |
|---|---|---|---|
| Template licensing mistaken for transferable | Legal claim, forced rework, delivery delay | Clean-room design; license inventory blocker; written buyer acknowledgement | Seller + buyer counsel |
| Offline sync loses or double-books a sale | Wrong stock and money; trust loss | Durable outbox, client-key replay, server-authoritative stock, explicit conflict UI, queued-sale preservation across 401, fault-injection tests | Engineering |
| Outlet policy is stale on a fresh device | Wrong tax or discount cap until the first online refresh | Policy is learned from the newest server order on cache refresh and from every applied sale; the sale screen states when defaults are in use; server audits tax-rate deviations | Engineering |
| Printer SDK terms or hardware incompatibility | Receipts fail at the counter | Sink interface with PDF/browser fallback; pilot a tested printer list | Engineering + buyer |
| Scope grows beyond MVP | Delay and quality dilution | PRD out-of-scope list; change control via decision policy | Buyer product owner |
| Personal-data obligations are underestimated | Regulatory exposure | Data inventory, counsel review, DPA, retention/anonymization tooling | Buyer as Controller |
| Buyer lacks ops capacity for self-hosting | Outages, poor backups | Compose runbook, backup drill, optional managed hosting with DPA | Buyer |
| Dependency license drift | Handover blocker | Lockfile license report in WP1 and WP9; inventory update per dependency | Engineering |
| Backup passphrase lost or escrow incomplete | Every encrypted dump is unrecoverable | Two named custodians, secret-manager storage, rotation/escrow procedure in `docs/ops/backup-runbook.md`; fail-closed sidecar | Buyer ops + Engineering |
| Backup lives only on the database host | Host loss loses database and backups together | Documented off-host copy with 3-2-1 guidance; buyer-owned monitoring and quarterly restore rehearsal | Buyer ops |
| Direct Bluetooth printing untested on hardware | Receipts fail or misalign at the counter | Project-owned ESC/POS over standard SPP, printer picker with explicit errors, share/PDF fallback; buyer pilot with its 58/80 mm printers before go-live | Engineering + Buyer |
| Printer permissions/pairing vary by Android vendor | Empty device list or denied connect | Permission state surfaced in Bahasa; pairing stays in Android Settings; screenshot/instructions in the printer picker | Buyer pilot |
| Aggregate gate/CI do not build the optional backup image | A Dockerfile/compose regression can pass the gate | The WP9 drill builds it; add a CI image-build step when the buyer owns the pipeline (WP1/WP8 path) | Buyer/CI owner |
| Cross-outlet data leak after outlet isolation ships | One branch's staff sees another branch's customers, vehicles, orders, or reports; personal-data exposure | Server-side active-outlet predicate on every read, denial audit, per-resource integration matrix, mobile cache reset on switch, SM-11 target of zero incidents | Engineering |
| Existing customer/vehicle split mis-assigns data (only if non-empty data appears) | A customer or vehicle becomes invisible at the branch that served it, or personal data is duplicated to an outlet that never used it | No real data exists now, so reset/reseed avoids the risk; if data appears, use the M1 contingency with dry-run counts, backup, reconciliation, and a flagged review queue | Engineering + Buyer |
| Manual transfer corrupts stock or reports | Stock moves twice, source goes negative, or a transfer is counted as revenue | Paired atomic ledger rows, no-override non-negative source, idempotency key, no order/payment rows, transfer acceptance tests | Engineering |
| Stale business-wide wording outside the reconciled plan | Implementers follow the old rule and rebuild a business-wide plate constraint or history read, recreating the exposure | `docs/plan/work-packages.md` is reconciled (WP2/WP5 and traceability marked superseded; P1–P7 recorded). Remaining stale text: `AGENTS.md` (explicitly out of scope), `docs/adr/0001-stack-and-architecture.md` §1.1/§3.5 (amended by ADR-0002 but not inline), and the product-truth line in `docs/marketing/competitors.md`. Their owners must revise before P1; PRD 1.2-draft and ADR-0002 are the current product/architecture source | Engineering lead + doc owners |

---

## 7. Verification performed

### 7.1 Kickoff document checks (2026-11-26)

| Check | Result |
|---|---|
| Repository state | Clean before kickoff; only `LICENSE` tracked; branch `main` |
| Git hooks path | Unset; no hooks installed by this kickoff |
| License verification | Each planned dependency checked against npm registry or upstream license on 2026-11-26 |
| Document neutrality | **PASS on the kickoff tree** — no local paths, internal names, private registries, or credentials |
| Structural checks | 0 broken Markdown links; `orca.yaml` and `.omp/config.yml` parse as YAML; `tokens.json` parses as JSON; 71/71 FR defined |
| Design contrast | 39 token pairs verified from hex values with 0 mismatches |

### 7.2 WP1 execution checks (2026-11-26, branch `feat/wp1-walking-skeleton`)

| Check | Result |
|---|---|
| Toolchain | Node 26.13.1 via fnm; npm 11.20.0; Docker 29.4.0; Compose v5.1.2; gitleaks 8.30.1 |
| `npm ci` | **PASS** — one root lockfile, clean install |
| `npm run typecheck` | **PASS** — TypeScript 7.0.2 strict, exit 0 |
| `npm run lint` | **PASS** — ESLint 10.15.0, no findings |
| `npm run test:unit` | **PASS** — 1 file, 5 tests (health payload mapping, migration labels) |
| `npm run test:integration` | **PASS** — 1 test against PostgreSQL 19.0 (`workshop_pos_test` on 55432) |
| `npm run test:e2e:web` | **PASS** — 1 Chromium test (heading, `lang="id"`, health link, keyboard focus, viewport fit) |
| `npm run build` | **PASS** — `/` static, `/api/v1/health` dynamic, no DB access at build time |
| `bash scripts/license-report.sh` | **PASS** — 637 locked packages (runtime 109, dev 482, optional 46); `caniuse-lite` pinned exception; 14 optional non-permissive entries (sharp/libvips only, image-excluded); no disallowed runtime license |
| Compose config | **PASS** — `compose.dev.yaml` and `compose.yaml` parse (`docker compose config`) |
| Dev Compose stack | **PASS** — `docker compose -f compose.dev.yaml up -d --build web` built the dev image, PostgreSQL became healthy, the web container's healthcheck reached `healthy`, `/` rendered the `h1`, and `/api/v1/health` returned 200 |
| Production image | **PASS** — build succeeded with a build-time assertion that `sharp`/libvips are absent; runtime runs as non-root `nextjs`, read-only rootfs, `cap_drop: ALL`, `no-new-privileges`; `/api/v1/health` returned 200 with `database:"up"`, `migration:"none"`; paused PostgreSQL returned 503 `database:"down"` in 3 s (query timeout) and recovered to 200 after unpause; no error text leaked |
| Host dev path | **PASS** — root `.env` loaded by `next.config.mjs`; `npm run dev` served `/` and `/api/v1/health` returned 200 against the Compose database |
| Host database access | **PASS** — `psql "postgresql://…@127.0.0.1:55432/workshop_pos_test" -c 'select 1'` without environment overrides |
| Secret scan | **PASS** on the source tree after removing local build artifacts: `gitleaks dir .` found no leaks. Local `.next` build caches contain generated signing keys and must stay out of scans/commits (they are gitignored) |
| Aggregate gate | **PASS** — `bash scripts/check.sh` exited 0 on a fresh development volume (`down -v` first): Docker preflight and test-DB readiness, then typecheck → lint → unit (5) → integration (1) → E2E (1) → build |
| Design evidence | Chromium at 320, 390, 768, and 1440 px: one `h1`, health link `href`, 2 px focus ring with 2 px offset and 4 px radius, no horizontal overflow; contrast 16.2 / 17.73 / 7.68 / 7.96. Real Android/iOS hardware, Firefox, WebKit, and OS dark mode: **NOT VERIFIED** |
| Docker base images | **PASS** — `postgres:19-alpine`, `node:26.13.1-alpine`, and `caddy:2-alpine` pulled; `caddy validate` on `docker/Caddyfile` returned "Valid configuration" |
| Script syntax and DB entrypoints | **PASS** — `bash -n` clean on all `scripts/*.sh`; `npm run db:migrate` and `npm run db:seed` print the WP2 hand-off message and exit 0 |

### 7.3 WP3 execution checks (2026-11-26, branch `feat/wp3-auth-rbac-outlets`)

Focused checks were run before review. The aggregate `scripts/check.sh` gate is run once on the frozen candidate; its result is recorded in §7.4 after that run.

| Check | Result |
|---|---|
| `npm run test:unit --workspace @workshop-pos/contracts` | **PASS** — 26 tests (contracts round-trip, Bahasa messages, phone/username normalization, OWNER exclusion, password policy reuse, unlock schemas) |
| `npm run test:unit --workspace @workshop-pos/auth` | **PASS** — 208 tests in 4 files (Appendix A matrix literal transcription, lockout arithmetic/keying, per-IP throttle, request guard) |
| `npm run test:integration --workspace @workshop-pos/auth` (Compose test DB) | **PASS** — 41 tests (per-IP throttle, login by email/username/phone, 5th-failure 429, alias lockout + reset, concurrent burst, deactivation, idle web + mobile bearer, outlet scope/switch, cross-outlet audit, device-token hash/revoke, staff CRUD/unlock, last-active-outlet guard, retention prune) |
| `npm run test:unit --workspace @workshop-pos/web` | **PASS** — 33 tests (health, safe next path, HTTP origin/body/IP/redirect helpers, page loading skeleton) |
| `npm run test:integration --workspace @workshop-pos/web` | **PASS** — 13 tests (health + every discovered `/api/v1/**` route rejects a request without a credential) |
| `npm run test:e2e:web` (Chromium) | **PASS** — 22 tests (login/invalid/lockout/deactivated/expired, Owner creates+edits+deactivates+unlocks staff, Cashier 403 pages and API, outlet create/edit/switch including a multi-outlet Cashier, 320 px overflow) |
| `npm run typecheck` / `npm run lint` (auth, contracts, web) | **PASS** — 0 errors, 0 warnings |
| `bash scripts/license-report.sh` | **PASS** — 749 locked packages; `better-auth` 1.7.28 and its MIT transitive tree; no disallowed runtime license. The classifier now treats npm `devOptional` packages as dev-only and reports the build-only `lightningcss` native children explicitly |
| `docker compose -f compose.dev.yaml config` / `docker compose -f compose.yaml config` | **PASS** — both parse; production requires `BETTER_AUTH_SECRET` with no default |
| Dev-login provisioning | **PASS** — seed accounts provisioned from a runtime password; counts only, no plaintext output |
| 403 denial | **PASS (next dev)** — Cashier direct `/users` and `/outlets` return HTTP 403 with the Bahasa forbidden boundary; verified by Playwright response status |
| Design evidence | **PASS (Chromium)** — 1440/1024/768/390/320 px: no horizontal overflow; 400 px login card; 44 px targets; keyboard focus ring; token-aligned light palette. Real Android/iOS, Firefox, WebKit, OS dark mode, and a hardware printer: **NOT VERIFIED** |

**Known gaps recorded, not silently accepted**

- Phone uniqueness is enforced in the WP3 service, but `packages/db` has no unique constraint on `(businessId, phone)`; concurrent creation can still race until WP2 adds one. WP3 does not edit `packages/db`.
- `login_attempts` rows are pruned for touched keys and globally after 30 days. The login route also has a bounded in-process per-IP throttle (30 failures/15 minutes, DEC-0011); a multi-replica deployment still needs the WP8 edge/IP throttle for cross-process coverage.
- ADR-0001 §3.4's per-user device list/revocation endpoint is not part of WP3; only token issuance, idle revocation, logout, and deactivation revocation exist. Assign the endpoint to WP7/WP8.
- The production `next build`/`next start` 403 status and the Docker image build are **NOT VERIFIED** until the aggregate gate/build and an image build are run.
- The `(back-office)/loading.tsx` route-group skeleton was removed because it forced a 200 before `forbidden()`; page-level Suspense now provides `Memuat…` states below the permission check.
- The auth pool uses the WP2 helper's default timeouts; WP1's health pool has tighter statement/query timeouts. Not changed here.
- Production first-Owner onboarding is not implemented in WP3. `provision:seed` targets only the four synthetic seed rows and refuses production unless explicitly overridden; a real installation needs a deliberate Owner-bootstrap runbook (WP8/WP9). Do not describe the seed CLI as a production onboarding path.

### 7.4 WP3 aggregate gate (2026-11-26, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` was run once on the frozen candidate after the completion audit. It exited 0.

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — dev database recreated and healthy; `workshop_pos_test` reachable |
| `npm run typecheck` | **PASS** — web, auth, contracts, db; 0 errors |
| `npm run lint` | **PASS** — all four workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 33, auth 208, contracts 26, db 11 (278 total) |
| `npm run test:integration` | **PASS** — web 13, auth 41, db 63 (117 total) |
| `npm run test:e2e:web` | **PASS** — 22 Chromium tests; E2E reset guarded to the disposable dev DB; Cashier `/users` and `/outlets` return HTTP 403; Owner unlock and multi-outlet Cashier switch covered |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; all API routes dynamic, `/login`, `/users`, `/outlets` dynamic; Proxy compiled |

The only post-gate edit was this documentation row (no code, config, test, or dependency changed). The E2E dev server logged one non-fatal `destination stream errored while writing data` after an intentionally aborted navigation; no test failed and it did not reproduce in the final run.

### 7.5 WP4 execution checks (2026-11-27, branch `feat/wp4-web-shell-catalog-inventory`)

WP3 was merged to `main` as PR #3 (`344de62`) before WP4 started. Focused checks below were run on the final working tree after the review/repair round; the aggregate gate runs once on the frozen candidate after the completion audit.

| Check | Result |
|---|---|
| `npm ci` | **PASS** — clean install from the single root lockfile, 576 packages |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens; 0 errors |
| `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 52, auth 208, contracts 37, core 25, db 11, design-tokens 4 (**337 total**) |
| `npm run test:integration` | **PASS** — web 41, auth 41, db 63 (**145 total**); catalog/inventory coverage includes active-outlet scoping, cost hiding, price/cost audit, opening stock, stock-in/adjustment, low-stock shortfall, append-only denial, ledger continuity, concurrent last-unit and duplicate replay, reversal pairing, WIB date boundaries, and cross-outlet audit |
| `npm run test:e2e:web` (Chromium) | **PASS** — 37 tests; shell/skip link, catalog CRUD + cost hiding, money-field Tab order, unsaved-change guard, inventory stock-in/adjustment/override, single ledger filter, Cashier 403 + audit row, and no page overflow at 320/390/768/1024/1440 |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/`, `/catalog`, `/inventory`, `/users`, `/outlets` dynamic; catalog/inventory API routes force-dynamic |
| `bash scripts/license-report.sh` | **PASS** — `@tanstack/react-table` 9.3.1 and its MIT tree recorded; no disallowed runtime license |
| Secret scan | **PASS on the source tree** — `gitleaks dir .` after removing gitignored `.next` and `test-results` build artifacts; no tracked secret. Local `.next` caches contain generated preview keys and stay out of scans/commits |
| Design evidence (Chromium) | **PASS** — 1440/1280/1024/768/390/320: no page overflow; sidebar 264/72, top bar 56 + 1 px rule, 44 px rows for single-line content; dark `data-theme` with token contrast 15.67/5.76; axe 0 critical/serious on catalog/inventory/legacy/login in light and dark; cashier has no cost column/text or mutation controls; `/inventory` returns a real 403. Real Android/iOS, Firefox, WebKit, OS dark mode beyond Chromium emulation, screen-reader output, 200%/400% zoom, and a 200-character reason are **NOT VERIFIED** |
| Known limitation | The catalog global search is catalog-scoped until WP5 adds vehicle/customer lookup; legacy WP3 users/outlets table density is unchanged by WP4; self-hosted Inter/IBM Plex Mono remain WP9 work, so the documented fallback stack renders; the dev server logs a non-fatal React warning from next-themes' pre-paint script (production build passes), and the dev DB must be re-seeded after E2E because the reset leaves test fixtures |

### 7.6 WP4 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` was run once on the frozen candidate after the completion audit and the §7.5 documentation update. It exited 0.

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, dev database healthy, `workshop_pos_test` reachable |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens; 0 errors |
| `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 52, auth 208, contracts 37, core 25, db 11, design-tokens 4 (337 total) |
| `npm run test:integration` | **PASS** — web 41, auth 41, db 63 (145 total) |
| `npm run test:e2e:web` | **PASS** — 37 Chromium tests |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/`, `/catalog`, `/inventory`, `/users`, `/outlets` dynamic |

The only post-gate edit is this documentation section and the status fields above (no code, config, test, or dependency changed). WP4 was merged to `main` as PR #4 (`cdf3036`) before WP5 started.

### 7.7 WP5 execution checks (2026-11-27, branch `feat/wp5-customers-vehicles-history`)

WP4 was merged to `main` as PR #4 (`cdf3036`) before WP5 started. Focused checks below were run after the consolidated review repair round; the aggregate gate runs once on the frozen candidate after the completion audit. **Historical scope note:** these checks record the delivered business-wide plate/history behavior; PRD 1.2-draft (BR-006/BR-012) supersedes it with per-outlet plate uniqueness and outlet-scoped history for every role (P1/P3, not started).

| Check | Result |
|---|---|
| `npm run test:unit --workspace @workshop-pos/contracts` | **PASS** — 3 files, 46 tests; customer/vehicle/history round-trips, phone canonicalization and masking, list payloads exclude address/notes/vin, plate input, year/odometer bounds, export document |
| `npm run test:unit --workspace @workshop-pos/web` | **PASS** — 8 files, 84 tests (WP5 DOM file: 24 static-markup tests for masked phone, anonymized row and actions, drill-down link, reuse notice, chip tones, collapse, out-of-range states) |
| `npm run test:integration --workspace @workshop-pos/web -- --run tests/customers-vehicles.integration.test.ts` | **PASS** — 25 tests against `workshop_pos_test`: `b 1234 xyz` → `B1234XYZ`, idempotence, duplicate reuse (200/reused, one row), exactly one customer, odometer/year/invalid-character rejection, list search by name/phone/raw plate, masked phone and omitted address/notes, VIN/notes omitted from list and history, history newest-first with lines/quantities/odometer/total/status/balance, empty history, 1,000-order page 40/40, Cashier own outlet vs Owner all outlets, cross-outlet denial + audit, Mechanic detail 403 + audit, anonymization (Owner only, audited, no erased values in audit, vehicles/orders preserved), export (Owner only, audited, reassignment exclusion, no bind-parameter list), draft/estimated balance agreement |
| `npx vitest run --config vitest.config.ts tests/vehicle-history.test.ts` (apps/web) | **PASS** — 8 tests on money/status mapping and the non-void balance rule |
| `npm run typecheck --workspace @workshop-pos/web` | **PASS** — 0 errors |
| `npm run lint --workspace @workshop-pos/web` | **PASS** — 0 errors/warnings |
| `npx playwright test tests/e2e/customers-vehicles.spec.ts` | **PASS** — 5 Chromium journeys: Owner creates customer+vehicle, full phone only in the edit dialog, duplicate `b …` plate reuse (single row, owner named, dirty-navigation guard), duplicate/out-of-range pages, read-only history, export JSON (`formatVersion: 1`), anonymization with reason and no residual name/phone/address/notes, VIN/notes never rendered; Cashier has no personal-data action and gets 403; unknown/malformed vehicle ids; populated PAID/COMPLETED-unpaid/VOID history with seeded orders at every width |
| Design evidence (Chromium) | **PASS at 1440/1024/768/390/320** on `/customers`, `/vehicles`, and a populated `/vehicles/[id]`: `scrollWidth <= innerWidth` on every page; 15 full-page screenshots in gitignored `apps/web/test-results/design-qa/`; payment status moved next to the date so “Lunas”, “Belum lunas”, and “Dibatalkan” are visible at 320 px before horizontal scroll; masked phone in lists, 44 px targets, role-gated controls absent rather than disabled |
| Privacy controls | **PASS (focused)** — full customer phone/address/notes and vehicle VIN/notes are management-only (Owner/Admin/Cashier); Mechanic list/history reads carry masked phone and no VIN/notes; anonymization and export are Owner-only and audited; audit entries store field names/counts only (founder decision 2026-11-27: names only); no PII in application logs or error responses; export is `no-store` JSON attachment |
| Design review | `designer` gate: no blocker, no contrast failure, no page-level overflow; the fixable majors (dead anonymized controls, phone hint, unbounded picker, dirty navigation, plate target, payment priority, out-of-range pages, line collapse) were fixed in the repair round. Remaining items are WP4-owned shared-shell work: global search, offline banner, DataTable `min-width`/`aria-sort`, Pagination disabled semantics, dark-mode `color-scheme`, template/token drift |
| Security review | `security-reviewer`: no critical/high finding; medium full-detail read fixed (management-only, audited), list payload minimization fixed, service-level denial audits added, export customer-only and scoped, history payment aggregation scoped, no new dependencies |
| Secret scan | **PASS on the final source tree** — gitignored `.next`/`test-results` removed first; `gitleaks dir .` scanned ~3.03 MB and found **no leaks** (exit 0). `gitleaks git .` also found no leaks across 15 commits. The 15 design screenshots were moved outside the worktree before the scan |

**Known limits recorded, not silently accepted**

- History is read-only and empty in a fresh installation until WP6 writes orders; populated rows are proven by integration tests and a synthetic-order Playwright fixture, never by a fake order API.
- Performance target NFR-002/AC10.5 (first page ≤ 5 s p95 at 1,000 orders) is structural only; the 1,000-order pagination test proves correctness, not latency. Real measurement is WP8.
- Customer/vehicle master data is business-level because the schema has no outlet column (BR-006/D-5); Cashier/Mechanic outlet scope applies to order history, not master rows. A Cashier can edit a customer/vehicle used at another outlet; a Mechanic can read the masked list but not the full detail. Changing master visibility would require a data-model change (WP2) and is not done here. **Historical:** DEC-0025/ADR-0002 supersede this with outlet-owned master data; P1 is implemented and P3 is not started.
- Masked phone search is an authenticated existence oracle and WP5 endpoints have no per-user rate limit; denial and export/anonymize spam is bounded only by authentication. WP8 owns edge/rate-limit hardening.
- Anonymization clears the customer row only; plate/VIN/vehicle notes and order linkage remain for financial integrity. Field-level retention is counsel-required (PRD §7.4/D-6).
- Export is order-level JSON (no payment references/line descriptions) and uncapped; a very large history is a memory risk, not solved here.
- Real Android/iOS, Firefox, WebKit, screen readers, OS dark mode, 200%/400% zoom, and a production build render are **NOT VERIFIED**. The dev-only Next indicator appears in the design screenshots.

### 7.8 WP5 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` was run once on the frozen candidate after the completion audit returned `complete`. It exited 0 in 152.80 s.

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, development database healthy, `workshop_pos_test` reachable |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens; 0 errors |
| `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 84, auth 208, contracts 46, core 25, db 11, design-tokens 4 (**378 total**, 21 files) |
| `npm run test:integration` | **PASS** — web 73, auth 41, db 63 (**177 total**); WP5 contributes 25 tests including the 1,000-order history and privacy/RBAC cases |
| `npm run test:e2e:web` | **PASS** — 42 Chromium tests (WP4 37 + WP5 5); the dev server logged a non-fatal `destination stream errored while writing data` after an intentionally aborted navigation and a pre-existing next-themes script warning; no test failed |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/customers`, `/vehicles`, `/vehicles/[id]`, `/api/v1/customers/**`, and `/api/v1/vehicles/**` dynamic; proxy compiled |

The only post-gate edits are this §7.8 block, the §7.7 secret-scan row, and the status fields above (no code, config, test, or dependency changed). WP5 was merged to `main` as PR #5 (`8a2a550`).

### 7.9 WP6 execution checks (2026-11-27, branch `feat/wp6-orders-payments-receipts`)

WP5 was merged to `main` as PR #5 (`8a2a550`) before WP6 started. Focused checks below were run after the consolidated review repair round; the aggregate gate runs once on the frozen candidate after the completion audit.

| Check | Result |
|---|---|
| `npm run test:unit` | **PASS** — web 104, auth 208, contracts 58, core 47, db 11, design-tokens 4 (**432 total**); WP6 adds the BR-007 lifecycle table, 58/80 mm receipt rows/stamps/wrapping, the AC3.1 pricing example, order/payment/receipt contract round-trips, and static-markup tests for receipt, summary, timeline, list, filter, and payment-status copy |
| `npm run test:integration` | **PASS** — web 119, auth 41, db 63 (**223 total**); WP6 contributes 35 tests against `workshop_pos_test`: AC3.1 figures and one decrement (20→19), empty/invalid order rejection, discount-cap denial + audit, approved override + audit, service-line vehicle requirement, product-only sale, idempotent replay and concurrent double submit, split and partial payments, non-cash ceiling and cash change, estimate issue/approval/revert with edits frozen, completion and paid-while-in-progress single decrement, unpaid void (Admin-only, stock restored once) and paid void (Owner-only, per-method refunds, reversal), pre-`PAID` payment correction with before/after audit, cross-outlet denial + audit, Mechanic work-list scoping, tampered client totals, receipt/reprint/void stamps, 80 mm outlet, WP5 vehicle history showing the paid order, and regression coverage for percent line discounts (stored amount + re-price), whole-completion rollback on a stock shortage, correction-to-PAID settlement, partial-paid void refunds, edits below collected money, estimate-vs-receipt print counts, active-Mechanic technician validation, Mechanic self-assignment on intake, header edits that do not change the discount needing no new approval, and the paid-void password re-authentication |
| `npm run test:e2e:web` (Chromium) | **PASS** — see §7.10 for the full-suite count; the WP6 spec adds 11 journeys: AC3.1 counter sale with the exact receipt and database figures, Cashier cap denial + audit, split payment, estimate→approval→work→completion→payment, Admin paid-void denial, Owner paid void with refunds and `DIBATALKAN`, reprint `SALINAN` + audit count, one-order double submit, Mechanic assigned-only list and intake-only screen, a partial counter tender that stays on the payment step, and 320/390/768/1024/1440 px overflow checks on the list, sale, detail, and print pages |
| `npm run typecheck` / `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/orders`, `/orders/new`, `/orders/[id]`, `/print/receipt/[id]`, `/api/v1/orders/**`, `/api/v1/payments/**`, and `/api/v1/receipts/**` dynamic |
| Design evidence (Chromium) | **PASS** — 1440 px and 390 px screenshots of the order list, counter sale, order detail, voided order, and receipt; no page-level horizontal overflow at 320/390/768/1024/1440; the receipt preview shows all 35/48 columns at a readable size and keeps the paper white in dark mode (verified by computed style: `#fff` paper, `#111` ink); browser print declares `@page size: <58/80>mm auto`; 44 px controls; permission-denied actions are absent rather than disabled. Real Android/iOS, Firefox, WebKit, a hardware printer, and screen-reader output are **NOT VERIFIED** |
| Design review | `designer` gate: 4 blockers and 13 majors triaged. Fixed in WP6-owned files: status and money are the first list columns; line/tender tables are consolidated with a visible scroll hint; the void dialog states the refund for partially paid orders; the empty-cart primary is disabled with a visible reason; the tender action shows the applied amount and a live change row; the paid-void dialog asks for the Owner password, verified server-side before the transaction; refunds are visible on the order detail; payment delete/correction dialogs name the method and amount; money is tabular; one accent primary per view; money and actions precede history on narrow screens; Bahasa forbidden/not-found boundaries; the receipt preview uses a readable token size with `@page` paper width and real print tokens. One defect stays **open in WP4 and was not edited here** (the brief forbids WP4 shell/token changes): `components/ui/{input,textarea}.tsx` and `.bo-select` use `border.default` (1.57:1) where `DESIGN.md` §2.2 assigns `border.strong` (3.61:1); WCAG 2.2 AA 1.4.11 needs 3:1 on the only boundary cue. Remedy is one class/token per primitive. Line and tender rows were rebuilt as responsive lists (not the WP4 1,000 px table), so quantity, totals, and the payment actor never clip; the order list uses stacked cards below 640 px. Deferred with reason: route-level `loading.tsx` would stream a 200 before `forbidden()`/`notFound()` (the WP4 precedent), so order routes keep real 403/404 statuses and WP8 owns a navigation-progress affordance; document-number typography, status rails, and share/PDF remain WP4/WP7/WP9 |
| Decision log | DEC-0012 (a payment row stores applied money; refunds reverse it; the two WP5 read sites were corrected and ratified), DEC-0013 (`PAID` terminal per BR-007, refunds for every tender on a void, correction-to-`PAID`, rejecting edits below collected money), and DEC-0014 (founder-ratified: audited pre-`PAID` tender deletion; `SALINAN` marks a print attempt) are recorded in `docs/ops/decision-policy.md` |
| Money semantics decision | `payments.amount` stores the money applied to the balance and `change_amount` stores returned cash, so a whole-order refund reverses exactly the retained money. The two WP5 read sites that subtracted change again (`vehicle-service.ts`, `customer-service.ts`) were corrected to `sum(amount)`; the change is still printed as the tendered cash row (`amount + change`) |
| Review regressions fixed | Consolidated review round: percent line discounts now persist their computed rupiah amount and re-price as percent XOR amount (a double-discount derivation bug is covered by a regression test); stock settlement/reversal is passed the order's open transaction so a later-line shortage rolls the whole completion back (test proves zero decrement rows); a pre-`PAID` correction that covers the total now reaches PAID with `paidAt`, timeline, and stock; partially paid voids record refunds; edits that would drop the total below collected money are rejected; estimate prints no longer inflate the receipt's `SALINAN` count; the counter stays on the payment step after a partial tender; a Mechanic's intake is auto-assigned to the Mechanic so it is readable immediately; header edits that leave the order discount unchanged no longer re-ask for approval; the print page is read-only until the operator presses Cetak (the POST then records exactly one attempt); a paid void re-authenticates the Owner's password server-side and audits a failed attempt (state matrix §2.10) |
| Known limits recorded | PAID is terminal except VOID under BR-007, so AC6.2's "paid while in progress then completed" is proven by rejecting the later completion while the ledger holds exactly one decrement; the print page is read-only on render and records one `receipt.printed` audit row per Cetak click; order search covers number/plate/customer name only (phone search was removed so a phone never lands in a GET URL or proxy log); order routes have no route-level skeleton so 403/404 statuses stay real; the paid-void password requirement is evaluated from the pre-lock read (a concurrent COMPLETED→PAID transition during the same request could skip the second prompt, though the role gate is re-checked inside the lock and only the Owner can void PAID) — WP8 hardening note; the input/select boundary contrast fix belongs to WP4; reports, void exclusion from sales totals, and native ESC/POS printing remain WP7/WP8 |


### 7.10 WP6 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` ran on the frozen candidate after the completion audit returned `complete`, then again after the consolidated review fixes (Mechanic intake, header-discount gating, read-only print render, paid-void re-authentication). The final run exited 0 in 172.71 s (`All gates passed.`).

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, development database healthy, `workshop_pos_test` reachable |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens; 0 errors |
| `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 104, auth 208, contracts 58, core 47, db 11, design-tokens 4 (**432 total**) |
| `npm run test:integration` | **PASS** — web 119, auth 41, db 63 (**223 total**) |
| `npm run test:e2e:web` | **PASS** — 53 Chromium tests (WP4 37 + WP5 5 + WP6 11; the full suite was re-run to capture the count and took 2.0 m) |
| `npm run build` | **PASS** — Next.js 16.4.6 production build of the full route table; `/orders`, `/orders/new`, `/orders/[id]`, `/print/receipt/[id]`, and the order/payment/receipt API routes dynamic |

**Post-gate edits:** only this §7.10 block, the §7.9 rows that record the consolidated review fixes and the founder-ratified DEC-0014, and the status fields above (no code, config, test, or dependency changed after the gate). The count-only re-runs of unit, integration, and E2E used the same frozen tree; they reset the disposable dev database as their documented setup does.

**Carry-over for WP4:** the input/textarea/select boundary uses `border.default` (1.57:1) where `DESIGN.md` §2.2 assigns `border.strong` (3.61:1); WCAG 2.2 AA 1.4.11 requires 3:1. WP6 did not edit WP4-owned files; the remedy is one class/token per primitive.

**Carry-over for PM:** a PRD errata at the next revision should align AC6.2's "paid while in progress, then later completed" wording with BR-007/AC8.1 (DEC-0013).

### 7.11 WP6.1 execution checks (2026-11-27, branch `feat/wp6-1-server-sync`)

WP6 was merged to `main` as PR #6 (`9f2fc8f`) before WP6.1 started. The seam adds `packages/contracts/src/sync.ts`, `POST /api/v1/sync`, `POST /api/v1/sync/[clientKey]/resolve`, `GET /api/v1/sync/conflicts`, and one additive offline-application function in `apps/web/lib/order-service.ts`; no schema, auth package, UI, mobile, or WP6 order/payment logic was rewritten.

| Check | Result |
|---|---|
| `npm run test:unit` | **PASS** — web 107, auth 208, contracts 66, core 47, db 11, design-tokens 4 (**443 total**). WP6.1 contributes 8 contract tests (envelope, money shape, conflict codes, result round-trips) and 3 hash tests (stable replay hash; actor/key/money sensitivity) |
| `npm run test:integration --workspace @workshop-pos/web` | **PASS** — 139 tests, including 17 WP6.1 cases against `workshop_pos_test`: first apply at the local price with one decrement, a `PRICE_CHANGED` notice, server-assigned timestamps, and the device time returned separately; replay returning the same order with an incremented attempt count and no duplicate order/payment/ledger row; same key with different content rejected; `STOCK_INSUFFICIENT` with local/server quantities and no order/ledger; one failing sale not blocking the next; Admin override of two short lines (one unflagged decrement, one `OVERRIDE` row, reason persisted, stock −11); Mechanic list/void denials audited and a Cashier void with a cash refund row, no decrement, and a cleared conflict; replay of a resolved result; cross-outlet/device denial audited; `PLATE_REASSIGNED` conflict and explicit re-link without mutating the vehicle; void and stock-short re-confirmation of plate conflicts; `CASH_REPORTING` on a prior-business-date sync; bearer conflict listing pinned to its outlet; payment-sum and local-tax arithmetic rejection; above-cap discount and tax-rate mismatch audits; and an idempotency-key collision mapped to a stable 409 without a sale. The existing WP6 order/payment/void cases still pass |
| `npm run typecheck` / `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/api/v1/sync`, `/api/v1/sync/[clientKey]/resolve`, and `/api/v1/sync/conflicts` are dynamic |
| Review round | `reviewer` + `security-reviewer`: the late-conflict 500, nondeterministic timeline tie, cross-outlet replay audit rollback, unpinned bearer conflict list, and idempotency-key collision were fixed; above-cap discounts and device/setting tax-rate differences now write audit rows. Remaining nits (unpaginated list, body cap vs 100-line contract, second copy of note text, unbounded `changeAmount`) are recorded as limits. `completion-auditor` returned PASS on the final candidate |
| Decision review | `decision-reviewer` approved DEC-0015 (a Cashier may void a queued conflict under `create_sale`; normal order voids still need `void_unpaid`) and DEC-0016 (offline above-cap discount and tax-rate deviations apply with local money and an audit row). Both are Tier 2 reference-matching, recorded in `docs/ops/decision-policy.md` |
| `gitleaks dir .` | **PASS on source** — the first scan reported 13 `generic-api-key` matches exclusively inside the gitignored `apps/web/.next/**` build output; after removing that generated directory the rescan reported `no leaks found` (3.52 MB scanned) |

**Behavior evidence:** the client key is unique per business and the stored result is returned verbatim on replay, with the attempt count and last-attempt time advanced; the order, payments, stock decrement, `sync_keys` row, and stored result commit in one transaction. Local unit prices, discounts, tax, and tender amounts are validated arithmetically against the local tax rate and persisted without repricing. Stock is checked under `FOR UPDATE` product locks; a shortage writes nothing. Overrides flag only the line that drives the balance negative. A void creates `DRAFT` order → lines/payments → refunds → `VOID` so the financial-history trigger stays satisfied, with no ledger row. Order and payment timestamps are server-assigned (a wrong device clock cannot future-date a report); the device time is retained in `sync_keys.device_recorded_at` and the response. Resolution keeps the sale attributed to the capturing cashier while the resolver is the audit/ledger actor. A Cashier without override permission may void the queued sale (DEC-0015); a Mechanic is denied and audited. A late second conflict (for example the plate moves again before an override) is persisted as the new code and returned rather than escaping as a 500. Offline above-cap discounts and device/setting tax-rate differences apply with the paid money but write `sync.discount_above_cap` / `sync.tax_rate_mismatch` (DEC-0016). The order timeline breaks same-timestamp ties with the initial `DRAFT` event first. Bearer conflict listing is pinned to the device outlet and requires `create_sale`. Denials use WP3's `auditDenial` (cross-outlet and role), and conflicts remain listable until `resolved_at` is set.

**Recorded limits:** the WP2 `sync_state` enum is `QUEUED | APPLIED | CONFLICT`, so the brief's fourth state is derived: resolution writes `resolved_at`/`resolved_by` (override also becomes `APPLIED`; void stays `CONFLICT` with resolution markers) and the API reports `RESOLVED`. The original sync request is stored beside its result in `idempotency_keys.response_body` because `sync_keys` has no payload column; resolution needs the local snapshot, so free-text notes/references exist in a second table with no purge path yet (WP8 retention). The shared 16 KiB JSON body cap (WP3) still applies to sync uploads and a contract-maximum 100-line cart can exceed it. Local discount-cap and tax-rate deviations are audited rather than blocked (DEC-0016); `CASH_REPORTING` is raised by a business-date rollover because WP8 has no day-close table yet. Device time is never used as a report timestamp; only the `CASH_REPORTING` comparison reads it. A business-wide client key means another outlet that learns a key can claim it first (WP2 schema uniqueness); a collision with an online idempotency key is mapped to a stable 409, not a 500. Conflict listing is unpaginated and unbounded. Route-level bearer HTTP exchange with a real device token, the mobile client, UI, and multi-day e2e synchronization are **NOT VERIFIED**; the integration cases drive the same service with bearer/web contexts.

### 7.12 WP6.1 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- npm ci` reinstalled the tree from the committed lockfile (576 packages, exit 0, 12.25 s). After the review fixes, `fnm exec --using=26.13.1 -- bash scripts/check.sh` ran on the frozen candidate and exited 0 in 169.89 s (`All gates passed.`); the earlier post-`npm ci` gate also passed.

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — development database healthy; `workshop_pos_test` reachable |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens; 0 errors |
| `npm run lint` | **PASS** — all six workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 107, auth 208, contracts 66, core 47, db 11, design-tokens 4 (**443 total**) |
| `npm run test:integration` | **PASS** — web 139, auth 41, db 63 (**243 total**) |
| `npm run test:e2e:web` | **PASS** — 53 Chromium tests |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; the three sync routes are dynamic |
| `gitleaks dir .` | **PASS** — after removing the generated `apps/web/.next` directory, no leaks found (3.52 MB scanned) |

**Post-gate edits:** only this §7.11/§7.12 documentation block and the removal of generated `.next` output (no code, config, test, or dependency changed after the gate).

### 7.13 WP7 execution checks (2026-11-27, branch `feat/wp7-mobile-offline-pos`)

WP6.1 was merged to `main` as PR #7 (`c8a38ec`) before WP7 started. The mobile workspace consumes `packages/contracts/src/sync.ts` and the existing catalog/customer/vehicle/order/auth endpoints; no server route, schema, auth package, or web UI was edited. The thermal printer dependency remains uninstalled (`REVIEW`).

| Check | Result |
|---|---|
| `npm ci` | **PASS** — reinstalled the tree from the committed lockfile after the mobile dependencies were added; exit 0 (67.65 s) |
| `npm run typecheck` | **PASS** — all seven workspaces including `@workshop-pos/mobile`; 0 errors |
| `npm run lint` | **PASS** — web/auth/contracts/core/db/design-tokens plus mobile; 0 errors/warnings |
| `npm run test:unit` | **PASS** — web 107, auth 208, contracts 66, core 47, db 11, design-tokens 4, mobile 72 (**515 total**, 38 files) |
| Mobile sync-contract test | **PASS** — the AC3.1 offline payload (`1×250000` product + `1×50000` service, 10% order discount, 11% PPN, cash 300000) parses with the shared `syncApplyRequestSchema`; total `299700`, tax `29700`, per-line tax `24750`/`4950`, payment `amount=299700`, `changeAmount=300` |
| Offline sale and outbox | **PASS** — one SQLite transaction writes `local_orders` + `outbox`; the queue survives a real file reopen; a row left `SENDING` by a force-kill returns to `QUEUED`; cashier discount caps block before any row is written; a duplicate client key cannot create a second local order |
| Sync engine (client) | **PASS** — deterministic `seq` order, single-flight run, replay of the same client key with the identical payload, jittered exponential backoff (2 s → 5 min cap), one transient/permanent failure not blocking the next row, conflict rows never retried, and a 401 aborting the run while leaving both queued sales intact |
| Conflict decisions | **PASS** — `STOCK_INSUFFICIENT` shows product/local quantity/server stock/money; override is refused for a Cashier even when the API is reachable; void and override require the outlet minimum reason; unresolved conflicts persist across runs and are only cleared by an explicit resolve response |
| Cache and erasure | **PASS** — catalog stock is cached as provisional; only masked customer phones are stored; vehicle history survives offline; 401 clears read-only personal caches but keeps paid-but-unsynced sales; explicit destructive sign-out purges the queue and every personal cache table |
| Receipt | **PASS** — 35/48 columns, no row wider than the paper; offline stamp `SALINAN LOKAL — BELUM TERSINKRON`; final invoice number removes the stamp; `SALINAN` and `DIBATALKAN` stamps; ESC/POS bytes initialize, print, and cut; non-ASCII receipt punctuation is transliterated. Real printer output is **NOT VERIFIED** |
| RNTL | **PASS** — 8 component tests: keypad `000`/backspace/limit/clear, sync-chip offline/conflict/online copy, offline banner, the conflict screen for Cashier (no override) and Admin (reason-gated override), and the inactivity lock/absolute expiry timers |
| Auth-boundary and transport regression | **PASS** — 4 HTTP-client tests: a 401 with no bearer token (failed login) never clears the device session; a rejected bearer token triggers exactly one session clear and is sent only in the Authorization header; a server error never echoes the token; production `http://` fails closed while development loopback HTTP is accepted (NFR-007) |
| License report | **PASS** — `bash scripts/license-report.sh` reports no disallowed runtime license. The founder approved the minimal WP1-gate change on 2026-11-27: SPDX `OR` alternatives are evaluated correctly (`node-forge` BSD-3-Clause chosen over GPL-2.0) and Expo-CLI `lightningcss` (MPL-2.0) is a recorded build-only exception because it is not bundled into the APK. The pre-existing dev/optional buckets remain review-only; WP1/WP8 must add a forbidden-license hard fail before handover |
| Design QA (static) | **PASS after fixes (visual `NOT VERIFIED`)** — token-only palette/type, role-aware four tabs, 64 dp tab bar with safe-area inset, 56 dp header/sale summary, 48 dp control targets, 3:1 control boundaries and accent selected segment, paper-white receipt, pinned payment balance, bottom receipt action bar, honest loading/error/`—` states, WIB timestamps, shared order-status labels, and a conflict `PERLU TINJAUAN` stamp. Remaining design debt: lifecycle `StatusRail`, mono `PlateText`, header avatar/profile sheet, quantity keypad, native `Alert` → in-app sheet, visible search labels, theme toggle, tablet rail/two-pane, and long-content/font-scale visual captures. No screenshots or device renders exist |
| Auth storage | **PASS (unit)** — the bearer token and session snapshot live in SecureStore; sign-out clears them; PIN enrollment stores only a salted SHA-256 verifier; five wrong attempts trigger a 60 s lock and two lockouts require the full credential. A stored session with an unreadable PIN verifier fails closed to full sign-in, and unlock checks absolute expiry. Device keystore behavior on a real Android build is **NOT VERIFIED** |
| Decision log | DEC-0017–DEC-0022 recorded in `docs/ops/decision-policy.md`: 401 queue preservation, outlet-switch guard (founder 2026-11-27), learned outlet policy, destructive sign-out/erasure, production HTTPS with dev-only HTTP (founder 2026-11-27), and SPDX `OR`/Expo-CLI license exception (founder 2026-11-27, review 2027-05-31). DEC-0015 covers conflict void/override |

**Behavior decisions recorded in the client**

- Money is local-authoritative. The mirrored pricing module reproduces the server allocation/rounding rule exactly and the payload is validated with the shared contract before the local transaction.
- Stock is server-authoritative. Local stock is always labelled provisional until a server refresh; a conflict is a persistent queue state, never a dismissed toast.
- Outlet policy (tax, paper width, cashier discount cap, void-reason minimum) has no mobile endpoint. The app learns it from the newest server order on cache refresh and from every applied sale, and falls back to the documented server defaults (11% PPN, 58 mm, 0% cashier cap, 10-character void reason) until then. The sale screen names the default source; the server audits a tax-rate deviation.

**Recorded limits and `NOT VERIFIED` items**

- No Android emulator, physical device, APK build, cold-start measurement, or thermal printer was available. APK size ≤ 60 MB, cold start ≤ 5 s, print p95 ≤ 5 s, real 58/80 mm output, TalkBack, OS font scaling, tablet layout, auto-lock timing on a real device, and iOS are **NOT VERIFIED**.
- The native printer transport is intentionally absent (Epson SDK `REVIEW`). `Cetak struk` reports "Printer tidak terhubung" and offers share/PDF, which work offline.
- The destructive sign-out screen requires a reason, but no server audit endpoint exists for a local logout; the reason gates the action and is not transmitted. WP8/retention work should decide whether a local audit trail is required.
- The local settings snapshot lacks receipt header/footer text until a server settings API exists; the receipt uses the header/footer learned from a previously synced order when available, otherwise none.
- Conflict resolution is online-only by design; the screen keeps the conflict visible offline instead of queueing a decision that the server has not accepted.
- Design QA remaining (not blockers after the fix round): lifecycle rail on cards, mono plate treatment, header avatar/profile sheet, quantity keypad sheet, in-app confirm sheets instead of native alerts, visible search labels, per-device theme toggle, and the 768–1024 dp rail/two-pane layout. These require visual/device work and are recorded as WP7 design debt.
- The mobile app uses `expo-router` typed-route strings; no deep-link allowlist or universal-link configuration exists, and an unknown deep link lands on the route guard. App-link hardening is WP8/WP9 work.
- No device-level rate limit exists for repeated PIN attempts beyond the in-app delay; Android keystore hardening and device management are handover/ops work. The PIN verifier is a salted SHA-256 (fast KDF) and is defense-in-depth only; a native KDF is a future hardening item.
- An inactivity timer locks the device at the outlet's idle timeout, but DESIGN §7.7's shared-device user list, server-side PIN recovery/Admin unlock, and per-user cached views are not implemented; the shipped flow is a single cached user with a local 6-digit PIN and full sign-out to switch users. This is a recorded design gap for the next mobile iteration.
- Queue rows are scoped by outlet but not by creating user: the next same-outlet staff member can see a predecessor's unsynced sale/receipt. The server attributes the applied order to the token that syncs it (the contract has no actor field). This is an accepted minimization/attribution limit; syncing before a shift change is the operational control.
- Sign-out, PIN forgot, and session expiry make a best-effort `POST /api/v1/auth/logout` to revoke the bearer token; when offline the local credential is still removed but the server keeps the token until its idle/absolute TTL. Device revocation by an Owner remains the authoritative control.
- Receipt exports are deleted after share and swept from the dedicated cache directory on sign-out/expiry/outlet switch. `app.json` sets `android.allowBackup = false`; the generated manifest was not inspected in a real Android build.
- DESIGN §7.8's 768–1024 dp navigation rail is not implemented; the same four bottom tabs are used at every width. Tablet layout is **NOT VERIFIED**.
- Haptics (supplementary per DESIGN §7.3) are not wired; visual feedback is always present.

### 7.14 WP7 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` ran once on the frozen candidate after `completion-auditor` returned `complete`. It exited 0 in 343.03 s (`All gates passed.`).

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, development database healthy, `workshop_pos_test` reachable (the gate aborts otherwise) |
| `npm run typecheck` | **PASS** — all seven workspaces including `@workshop-pos/mobile`; 0 errors (also re-run directly before the gate) |
| `npm run lint` | **PASS** — all seven workspaces; 0 errors/warnings (also re-run directly before the gate) |
| `npm run test:unit` | **PASS** — mobile 72, web 107, auth 208, contracts 66, core 47, db 11, design-tokens 4 (**515 total**, 38 files); the unit counts were captured from the direct run immediately before the gate |
| `npm run test:integration` | **PASS** — no step failed; the gate log was tail-truncated, so this run's exact per-workspace counts were not captured (WP6.1 recorded web 139, auth 41, db 63 on the same server code) |
| `npm run test:e2e:web` | **PASS** — no step failed; 53 Chromium tests were the last recorded count on the same web code, but this run's count was not captured from the truncated log |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; the full route table including `/api/v1/sync/**`, orders, payments, receipts, and back-office pages was printed |

**Post-gate edits:** only this §7.14 block and the non-behavioural documentation corrections above (no code, config, test, dependency, or lockfile change after the gate). `gitleaks dir .` was run on the source tree immediately before the gate: no leaks found (3.99 MB scanned).

### 7.15 WP8 execution checks (2026-11-27, branch `feat/wp8-reports-audit-settings-hardening`)

WP7 was merged to `main` as PR #8 (`589418d`) before WP8 started. WP8 adds `packages/core/src/report-period.ts`, the reports/audit/settings/export contracts, report and export read models, Owner-only settings/branding services, the reports/audit/settings screens, the WP4 input/select contrast fix, `.woodpecker/ci.yml`, `.githooks/`, and `scripts/install-hooks.sh`. `packages/db`, WP3 auth, WP4 shell/tokens, WP5 master-data logic, WP6 order/payment logic, WP6.1 sync, and WP7 mobile code were not rewritten; the only WP4/WP5 edits are the input/select boundary classes and one vehicle-link accessible name required by the axe sweep.

| Check | Result |
|---|---|
| `npm run typecheck` | **PASS** — all seven workspaces (web, auth, contracts, core, db, design-tokens, mobile); 0 errors |
| `npm run lint` | **PASS** — all seven workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — mobile 72, web 116, auth 208, contracts 77, core 55, db 11, design-tokens 4 (**543 total**); WP8 adds 8 report-period tests, 11 report/settings/audit contract tests, and 9 report/audit DOM tests |
| `npm run test:integration` | **PASS** — web 171, auth 41, db 63 (**275 total**). WP8 contributes 20 tests against `workshop_pos_test`: exact daily sales/status counts, explicit zero day, outlet isolation and prior-day exclusion, payment mix with refunds and change, service-vs-product allocation reconciling with net sales, technician completed orders/lines/labour, stock valuation at a stated date, end-of-day figures and void reasons, Cashier own-outlet read + audited cross-outlet denial, Mechanic denial, CSV BOM/Bahasa header/integer values, ledger CSV `+07:00`, formula guard, export denial and audit, audit filters, Owner-only audit, end-to-end append-only rejection, Owner-only settings with before/after audit and unchanged order snapshot, branding audit, and the NFR-013 performance fixture |
| Report recomputation | **PASS** — fixtures: 3 paid orders, 1 voided paid, 1 completed unpaid, 1 draft on 2026-11-27; gross 500000, discounts 30000, tax 29700, net 499700; cash payments 424700 − refunds 75000 = expected cash 349700; product 349750 + service 149950 = 499700; technician 3 orders/3 lines/199950 labour; stock valuation 19×150000 + 5×50000 + 1×10000 = 3110000 |
| Report performance (NFR-013 / acceptance 4) | **PASS (measured)** — 1,000 orders × 100 lines = 100,000 lines over 365 days, 20,000 vehicles, 1 product/outlet: p95 daily sales 13.7 ms, payment mix 38.6 ms, service-vs-product 299.0 ms, technician 365.3 ms, stock valuation 9.9 ms, end-of-day 44.0 ms (threshold 10,000 ms). The fixture is inside the integration test and prints these values |
| `npm run test:e2e:web` | **PASS** — full Chromium suite 60 tests (WP4/WP5/WP6/WP7 53 + WP8 5 reports/settings/permissions + 2 axe); CSV download content asserted (BOM, Bahasa header, `Kas diharapkan`), settings success and audit filter, Cashier/Admin 403 on audit/settings/export APIs and pages, Cashier report read allowed by the PRD matrix |
| axe (WCAG 2.2 AA) | **PASS** — `@axe-core/playwright` tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` on `/login` and every back-office route (`/`, `/orders`, `/catalog`, `/customers`, `/vehicles`, `/inventory`, `/reports`, two report tabs, `/audit`, `/settings`, `/users`, `/outlets`): zero violations. The sweep fixed one WP5 vehicle-link accessible-name mismatch (`Lihat kendaraan X` → `Lihat N kendaraan X`) |
| Input/select contrast (carry-over) | **PASS** — default border `#C9D0CB` on `#FFFFFF` = **1.57:1**; the shared `Input`/`Textarea`, `.bo-select`, and `.wp3-input`/`.wp3-select` now use `#7C8A83` = **3.61:1** (WCAG 2.2 AA 1.4.11 minimum 3:1). Hover remains `#7C8A83`; invalid keeps the danger border with a 1 px outline |
| License report | **PASS** — `bash scripts/license-report.sh` reports no disallowed runtime license. `@axe-core/playwright` 4.14.1 and its `axe-core` tree are dev-only MPL-2.0 REVIEW; `@csstools/color-helpers` MIT-0 is recorded; neither ships in the runtime image |
| CI/hooks | **PASS (local evidence)** — `scripts/check.sh` runs license → typecheck → lint → unit → integration → E2E → build; local mode keeps Docker Compose, `WP_CI=1` uses provided `DATABASE_URL`/`INTEGRATION_DATABASE_URL`, creates the `_test` database if missing, and skips Docker only in that explicit mode. `.woodpecker/ci.yml` runs Gitleaks + `npm ci` + browser provisioning + exactly `scripts/check.sh`; `.githooks/pre-commit` scans staged secrets/whitespace and typechecks, `pre-push` runs the gate; `scripts/install-hooks.sh` sets `core.hooksPath`. The first remote CI run is **NOT VERIFIED** (no runner attached) |
| Secret scan | **PASS** — `gitleaks dir .` on the source tree after removing gitignored `.next`/`test-results`; no leaks |
| Bahasa Indonesia sweep | **PASS (review)** — every new report/audit/settings string, button, empty/error state, CSV header and validation message is product Bahasa; identifiers, comments, and commit messages remain English |

**Known limits recorded, not silently accepted**

- Daily sales figures count paid, non-void orders by `paid_at`; a paid order voided later is removed from the earlier day's figures and its refund lands on the refund day. This is the PRD's current-data recomputation model, not an immutable daily snapshot; an immutable end-of-day snapshot would need a schema addition (WP2).
- A repeated void reason is stored once per order; the audit log carries the actor and timestamp. The report lists the void's current reason, which is immutable after `VOID`.
- Stock valuation uses the ledger's server-assigned `created_at`. The integration fixture temporarily disables only `stock_ledger_server_created_at` to place historical fixture rows; production rows keep the server timestamp.
- CSV export caps the stock ledger at 100,000 rows with an explicit error. Report exports are bounded by the 366-day request range; a larger ledger export must be split by date/product.
- The audit log is business-wide for the Owner; the UI outlet filter is an optional narrowing control. Admin/Cashier are denied server-side and the denial is audited by the route guard.
- Branding uses the existing `businesses.product_display_name` / `logo_path` columns; logo upload/storage is intentionally absent (a path or `https://` URL only). No schema migration was added.
- Real Android/iOS devices, a thermal printer, APK size, cold start, Firefox, WebKit, screen readers, OS font scaling, and a live CI runner remain **NOT VERIFIED**.

### 7.16 WP8 aggregate gate (2026-11-27, frozen candidate)

`fnm exec --using=26.13.1 -- bash scripts/check.sh` was run once on the final tree after the focused fixes (signed-money rendering, strict audit/export date validation, blank-number settings guard, audit/report filter primitives, audited ledger cross-outlet denial). It exited 0 in 204.70 s (`All gates passed.`). Earlier runs during the same session were discarded because a source file changed while they were running; only this run counts.

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, development database healthy, `workshop_pos_test` reachable |
| License report | **PASS** — `PASS: no disallowed runtime licenses`; pinned `caniuse-lite` exception unchanged |
| `npm run typecheck` | **PASS** — web, auth, contracts, core, db, design-tokens, mobile; 0 errors |
| `npm run lint` | **PASS** — all seven workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — mobile 72, web 116, auth 208, contracts 77, core 55, db 11, design-tokens 4 (**543 total**) |
| `npm run test:integration` | **PASS** — web 171, auth 41, db 63 (**275 total**) |
| `npm run test:e2e:web` | **PASS** — 60 Chromium tests (2.1 m) |
| `npm run build` | **PASS** — Next.js 16.4.6 production build; `/reports`, `/audit`, `/settings`, the report/audit/settings/export API routes, and the existing order/catalog/customer/mobile-sync routes are dynamic |

**Post-gate edits:** only this §7.16 block and the §7.15 count/status rows (no code, config, test, dependency, or lockfile change after the gate).

**CI-mode status:** `WP_CI=1 DATABASE_URL=… INTEGRATION_DATABASE_URL=… bash scripts/check.sh` was also run on the final tree and exited 0 in 227.13 s (`All gates passed.`), proving the no-Docker, provided-PostgreSQL branch (including the `_test` database readiness check and the E2E CI database allowance). The remote Woodpecker pipeline itself is **NOT VERIFIED** because no runner is attached. The local default (Docker Compose) is the gate reported above.

### 7.17 WP9 focused verification (2026-11-28)

| Check | Result |
|---|---|
| Backup image | **PASS** — `postgres:19-alpine` + OpenSSL 3.5.9-r1 + bash; runs as `postgres`; streaming pipeline writes no plaintext |
| Encrypted backup | **PASS** — `workshop-pos-20261128T035332Z.dump.enc`, 110,928 bytes, 13 s on a loaded host; plaintext sha256 `337e31b8…cd843f`; streaming decrypt/checksum passed; `/backups` contains only mode-600 ciphertext, checksum, and HMAC |
| Ciphertext MAC | **PASS** — HMAC-SHA256 matched (`3ab5cd9c…`); one-byte tamper changed it (`aeccabd5…`) |
| Fail-closed / fail-loud | **PASS** — empty passphrase exits 1 and writes nothing; unreachable DB exits 1 with `backup failed: pg_dump/encrypt pipeline` and 0 "backup ok" lines (review regression fixed) |
| Crash cleanup / healthcheck | **PASS** — startup removes plaintext/partial leftovers; healthcheck exits 0 with a fresh dump |
| Restore + app smoke | **PASS** — decrypt checksum matched; `pg_restore` exit 0 in 2 s; source/restore counts identical (orders 11, lines 20, payments 10, product 1, `user` 5, audit 19, stock ledger 9, customers 1, vehicles 1); health 200 and `/login` 200 against the restored DB; **RTO 6 s** on the drill dataset |
| Compose profiles | **PASS** — default services are `db, web, proxy`; `--profile backup` adds `backup`; rendered passphrase is empty until supplied |
| Gitleaks history | **PASS** — `gitleaks git --redact -v .` exit 0 |
| Gitleaks working tree | **PASS after disposition** — first run found 8 generated-cache hits under gitignored `apps/web/.next/dev`; cache deleted, final run exit 0 (27.08 MB, no leaks) |
| License re-audit | **PASS** — `scripts/license-report.sh` exit 0, `PASS: no disallowed runtime licenses`; no dependency added by WP9 |
| `npm ls --all` | **PASS** — exit 0; only optional-peer notices |
| `npm audit --omit=dev` | **24 moderate, recorded** — dev/build tooling (`drizzle-kit` esbuild, Jest glob/minimatch, Expo CLI fingerprint); no server-runtime path; forced fix would break majors and is out of WP9 |
| WCAG 2.2 AA axe sweep | **PASS** — 2 tests / 27.9 s; 0 violations on `/login` and 13 back-office routes (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) |
| Keyboard/viewport | **PASS** — 10 auth/home tests / 22.5 s incl. keyboard reachable login with visible focus ring and 320 px no-overflow |
| Contrast | **PASS** — body 16.20:1, secondary 7.02:1, muted 5.07:1, link 7.28:1, white-on-accent 6.10:1, focus 6.10:1, input boundary 3.61:1, status pairs 6.37–8.48:1 |
| Bahasa sweep | **PASS** — targeted English-label scan of user-facing source returned 0 hits; printer strings are Bahasa |
| Mobile tests | **PASS** — 86 tests / 12 suites (14 new: transport + picker states) |
| Android compile | **PASS** — full build 21 m 25 s / 403 tasks, then 32 s incremental after the security fix; `EscposBluetoothModule` in `classes8.dex`; APK declares `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT` |
| Real printing/TalkBack | **NOT VERIFIED at WP9** — no device (`adb devices` empty) and no printer; no emulator used. Superseded on 2026-11-30: 58 mm printing is recorded in §7.37; TalkBack remains `NOT VERIFIED` after a founder-directed stop |
| FR-071 buyer branding | **PASS** — settings PATCH 200 is audited and the saved name/logo now render in the expanded sidebar wordmark, the 72 px collapsed rail (logo or up to two initials), the mobile top bar, the home `<h1>` and browser title, and the login card. The branding read needs no `manage_settings`: Cashier and Mechanic see it while `/settings`, `GET /api/v1/settings`, `GET/PATCH /api/v1/settings/branding` stay 403. A protocol-relative logo (`//host/file.png`, admitted by the contract's local-path pattern but neither a local path nor an `https://` URL) is dropped on read, so the wordmark falls back to text/initials instead of fetching a third-party origin. Evidence: 5 Playwright tests (Owner save → shell/home/title/login, role visibility, invalid logo 400 with no write, 80-char name at 1440/1024/768/390/320, no-logo fallback), 9 DOM tests, 2 integration tests (RBAC read, protocol-relative logo) |
| Cross-WP test repair | **PASS (test-only)** — the first gate run exposed a WP4 integration test that hardcoded 2026-11-27 while the server trigger stamps `now()`; the test now derives the WIB day from the stored row. No product code changed |

### 7.18 WP9 aggregate gate (frozen candidate)

Run in a fresh clone at `16bdb3aa09` with `fnm exec --using=26.13.1 -- bash scripts/check.sh`: **exit 0, 256 s, `All gates passed.`**

| Gate step | Observed result |
|---|---|
| Preflight / Compose database | **PASS** — Docker preflight, dev database healthy, `workshop_pos_test` reachable |
| License report | **PASS** — no disallowed runtime license; pinned exceptions unchanged |
| `npm run typecheck` | **PASS** — all seven workspaces; 0 errors |
| `npm run lint` | **PASS** — all seven workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — mobile 86, web 116, auth 208, contracts 77, core 55, db 11, design-tokens 4 (**557 total**) |
| `npm run test:integration` | **PASS** — web 171, auth 41, db 63 (**275 total**) |
| `npm run test:e2e:web` | **PASS** — 60 Chromium tests (2.5 m) |
| `npm run build` | **PASS** — Next.js 16.4.6 production build |

**Cross-WP test repair:** the first gate attempt failed one WP4 integration test because the `stock_ledger_server_created_at` trigger stamps `now()` while the test hardcoded 2026-11-27. The test now derives the Asia/Jakarta day from the stored row; it is a test-only change, and the gate was re-run from the fresh clone. No product code changed.

**CI-mode status:** `WP_CI=1 DATABASE_URL=… INTEGRATION_DATABASE_URL=… bash scripts/check.sh` on the same tree exited 0 in 171 s (`All gates passed.`), exercising the no-Docker, provided-PostgreSQL branch, `_test` readiness, and the E2E CI database allowance. The remote Woodpecker pipeline itself remains **NOT VERIFIED** (no runner attached).

---

### 7.19 FR-071 branding wiring (2026-11-28)

Branch `feat/fr071-branding-wiring`; `fnm exec --using=26.13.1 -- bash scripts/check.sh`: **exit 0, 202 s, `All gates passed.`**

| Gate step | Observed result |
|---|---|
| License report | **PASS** — `PASS: no disallowed runtime licenses.`; no dependency added |
| `npm run typecheck` | **PASS** — all seven workspaces; 0 errors |
| `npm run lint` | **PASS** — all seven workspaces; 0 errors/warnings |
| `npm run test:unit` | **PASS** — mobile 86, web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4 (**566 total**; web gained 9 branding DOM tests) |
| `npm run test:integration` | **PASS** — web 173, auth 41, db 63 (**277 total**; +2 branding tests: RBAC read and protocol-relative logo) |
| `npm run test:e2e:web` | **PASS** — 65 Chromium tests, 2.2 m (5 new FR-071 branding tests) |
| `npm run build` | **PASS** — Next.js 16.4.6 production build |
| `gitleaks dir .` | **PASS after disposition** — first run flagged 21 entries, all inside gitignored `apps/web/.next/**` build caches; caches deleted, rescan of 4.37 MB found no leaks |

**Viewport evidence:** the branding E2E renders an 80-character product name at 1440/1024/768/390/320 with no horizontal overflow, a 72 px collapsed rail that fits the compact mark, and an ellipsized name at 390/320. Logo rendering is asserted against a Playwright-served SVG because no brand asset is shipped; a real buyer logo URL is not part of this evidence.

**Logo origin:** only a same-origin path (`/…`) or an explicit `https://` URL is rendered. The contract's local-path pattern also admits protocol-relative values (`//host/file.png`); those are dropped on read and covered by an integration test.

**Not verified:** mobile/Android branding parity, real-device printing, TalkBack, and the remote CI run remain `NOT VERIFIED`.

---

### 7.20 Mobile router root — real-device navigation (2026-11-28)

Branch `fix/mobile-router-root`; delivery class `standard`; device Infinix X6882 (Hot 50), Android 14, arm64-v8a, `adb devices` state `device`, no emulator started.

| Check | Result |
|---|---|
| Root cause | `@expo/cli` `getRouterDirectory` returns `src/app` whenever that directory exists, checking it before `app`. `apps/mobile/src/app` held only provider/runtime modules, so Expo Router treated them as routes: Metro logged `Using src/app as the root directory for Expo Router` and one `Route "./AuthProvider.tsx" ... missing the required default export` per module, and the device opened `workshoppos:///` as "Unmatched Route". Navigation had never been exercised on a device, so no JS test caught it |
| Fix | `AuthProvider`, `AutoLock`, `RuntimeProvider`, `SaleProvider`, `SessionGate`, `SyncProvider`, and `runtime.ts` moved from `src/app/` to `src/providers/`; every `@/src/app/...` import rewritten in `app/**`, `src/providers/**`, and `tests/**`; `src/app/` removed. No auth, API, money, schema, or UI behavior changed |
| Convention | `apps/mobile/app/**` holds route modules only (all 20 files export a default component); shared providers/runtime live in `src/providers/**`; `src/app` must not exist |
| Regression guard | `apps/mobile/tests/router-root.test.ts` fails if `src/app` is recreated, if a provider module is missing from `src/providers`, or if one reappears under `app/` |
| Mobile tests | **PASS** — 88 tests / 13 suites (86 existing + 2 route-root guard tests) |
| `npm run typecheck` / `npm run lint` (`@workshop-pos/mobile`) | **PASS** — 0 errors, 0 warnings |
| Metro | Clean cache (`.expo` and the Metro cache removed); bundle rebuilt (3859 modules). No `Using src/app as the root directory for Expo Router` line and no `missing the required default export` warning |
| Install | `npx expo run:android --device <redacted>` → `BUILD SUCCESSFUL in 4m 18s`, debug APK installed and launched via `workshoppos://` |
| Cold start | `am force-stop` + `am start` → `Perangkat terkunci` PIN lock screen, no "Unmatched Route" |
| Owner login | Seed Owner (local disposable password provisioned for this run, never committed; API reached over `adb reverse tcp:3000`) → PIN enrollment → Jual shell with `Outlet Pusat`, `Pemilik: Rina Wijaya`, Online chip, `Stok server · 28 Nov 2026 13.45 WIB` after a catalog reload |
| Four tabs | Jual / Pesanan / Stok / Lainnya all render after login |
| Dev-only warning | One `The action 'ROUTE_NAMES_CHANGED' ... was not handled by any navigator` warning is logged during the login transition; React Native marks it development-only and it does not appear in production builds. No functional impact observed and it is unrelated to the route root; left unchanged (auth/navigation behavior is out of scope for this fix) |
| `gitleaks dir .` | **PASS after disposition** — first scan flagged 6 entries, all inside gitignored `apps/web/.next/dev` caches; caches deleted, rescan of 21.09 MB found no leaks |
| `bash scripts/check.sh` | **PASS** — exit 0, 305 s, `All gates passed.` License report clean, typecheck and lint 0 errors, `test:unit` (mobile 88/13 suites, web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4 = **568**), `test:integration` (web 173, auth 41, db 63 = **277**), `test:e2e:web` (65 Chromium tests), `next build` succeeded. Run as `env -u NODE_ENV … bash scripts/check.sh`: this Orca session exports `NODE_ENV=development` in the shell (confirmed with `echo "${NODE_ENV-unset}"`), and `next.config.mjs` loads the root `.env` without overriding an existing value, so a plain `next build` in that shell compiles in development mode and crashes prerendering `/_global-error` (`Cannot read properties of null (reading 'useContext')`). The failure reproduces on pristine `daf1852`, and the documented `bash scripts/check.sh` passes unchanged once the inherited variable is unset, so this is a session-environment artifact, not a repo defect or a branch regression; no web file changed |
| Observed anomaly | Resolved — see §7.21. The `Stok server` timestamp was fresh because the fetch succeeded; the session's active outlet was an E2E-created outlet with no catalog rows, so `Belum ada data` was the correct empty state. Not a router-root effect and not a catalog/cache defect |
| Still `NOT VERIFIED` | Real 58/80 mm printing, TalkBack, tablet layout, offline sale/queue flow on the device, and any screen beyond launch, login, and the four-tab switch |

**Post-gate edit:** after the gate run only this §7.20 documentation changed (gate-row wording, the observed-anomaly row, and this disclosure); no code, config, test, or dependency changed after it.

---

### 7.21 Empty spare-part list — root-cause investigation (2026-11-28)

Branch `chore/empty-spare-parts`; delivery class `standard`; no product code changed. Full evidence, commands, and query output: `docs/qa/empty-spare-parts-investigation.md`.

| Check | Result |
|---|---|
| Verdict | **Test-data contamination, not a catalog/cache defect** *for this contaminated DB.* The session was pinned to an E2E-created outlet with no catalog rows, so `Belum ada data` was the correct empty state. Follow-up §7.22 found a **separate** defect: a fresh install with an empty outbox did not fetch the catalog at all |
| Mechanism | OWNER/ADMIN scope is every active outlet ordered by name (`packages/auth/src/scope.ts`), and mobile sign-in takes `scope.outlets[0]` (`packages/auth/src/login.ts`). `Outlet Cabang mx02ncc1c6c420` sorts before `Outlet Pusat`, so the Owner session fetched the empty outlet |
| Contaminated DB (before reset) | 3 outlets: `Outlet Pusat` (seed), `Outlet E2E … Ubah` and `Outlet Cabang …` (both created by `apps/web/tests/e2e/outlets.spec.ts`); 8 products, 2 services, 14 orders — all in `Outlet Pusat`; owner sessions: 31 on the seed outlet, 12 on the Cabang outlet, 2 on the E2E outlet |
| API reproduction | Mobile-surface login → `activeOutletId 700d3cb0-…`; `GET /catalog/products` and `/catalog/services` → HTTP 200, total 0. Same bearer token after switching to the seed outlet → 8 products (first `BRK-001`, Rp 250.000, stok 14) and 2 services. Same query, same code path, outlet-scoped result is correct |
| Clean-DB baseline | `down -v` + migrate + seed (`1 product, 1 service`) + provision: mobile login → `activeOutletId b0000000-…-0002`; products total 1 (`BRK-001`), services total 1 |
| Mobile read path | Real `endpoints.ts` → `refresh.ts` → SQLite against the seeded server: refresh `catalog=2`, one `PRODUCT` row in `cached_catalog` for the active outlet with `is_active=1`, `listCatalog(itemType: "PRODUCT")` → `BRK-001 Kampas rem depan` |
| Device | Infinix X6882, `adb devices` state `device`, `BUILD SUCCESSFUL in 2m 55s`, `adb reverse tcp:3100`; Owner sign-in → Jual shows `Outlet Pusat`, and after a catalog reload `Stok server · 28 Nov 2026 14.34 WIB` with `BRK-001 · stok 20`. No emulator/AVD used. **Scope limit:** the app was not cleared, so prior SecureStore/SQLite state was present; this run did not exercise a fresh install with an empty outbox (see §7.22) |
| Regression guard | No new test in this investigation: `apps/mobile/tests/cache-refresh.test.ts` (snapshot write/read, failed-refresh retention, generation abort) and `apps/web/tests/catalog-inventory.integration.test.ts` (outlet-scoped list/filter, per-outlet SKU) already fail on a real read-path regression. The bootstrap path is now guarded by `apps/mobile/tests/sync-bootstrap.test.tsx` (§7.22) |
| Docs | New `docs/qa/empty-spare-parts-investigation.md`; `README.md` mobile section now states that `test:e2e:web` leaves its outlets behind and the disposable DB should be reseeded before a device demo |
| `bash scripts/check.sh` | **PASS** — exit 0, 242 s, `All gates passed.` License report clean; `test:unit` (mobile 88/13 suites, web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4 = **568**); `test:integration` (web 173, auth 41, db 63 = **277**); `test:e2e:web` 65 Chromium tests; `next build` succeeded. Run as `env -u NODE_ENV -u CI` because this Orca shell exports both |
| `gitleaks dir .` | **PASS after disposition** — first scan flagged 21 entries, all inside the gitignored `apps/web/.next/**` build output produced by the gate's `next build` (`prerender-manifest.json`, `preview-props.json`, `server-reference-manifest.json`, the `jose` chunks and their maps, `.rscinfo`/`.previewinfo`); the directory was deleted and the rescan of 21.12 MB found no leaks |
| Residual risk | A multi-outlet OWNER/ADMIN always starts mobile on the alphabetically first active outlet; there is no last-used memory. Auth/scope behavior, out of this investigation's ownership — noted for a future brief |
| Still `NOT VERIFIED` | Real 58/80 mm printing, TalkBack, tablet layout, and offline sale/queue flow on the device |

### 7.22 Mobile bootstrap catalog refresh — fresh-install fix (2026-11-28)

Branch `fix/mobile-initial-catalog-refresh`; delivery class `standard`; device Infinix X6882 (Hot 50), Android 14, `adb devices` state `device`, no emulator/AVD. Full evidence: `docs/qa/empty-spare-parts-investigation.md` §7.

| Check | Result |
|---|---|
| Root cause | `apps/mobile/src/providers/SyncProvider.tsx` refreshed the SQLite read cache only inside `runNow()` when `summary.applied > 0`. A fresh install signing in online with an empty outbox applied nothing, so no catalog request ran; the Jual tab reads only SQLite and rendered `Belum ada data`. §5.1 of the investigation never exercised this path because the app was not cleared |
| Fix | Bootstrap refresh on every signed-in/online transition, keyed by `${activeOutletId}:${online}`, independent of queue length; waits for NetInfo before any network call. A post-upload refresh waits out an overlapping bootstrap snapshot before taking a fresh one (pre-sale stock cannot be labelled `Stok server`). Refresh state is sequence-stamped so a superseded outlet/sign-out refresh cannot re-install an error. Jual re-reads SQLite on a cache-timestamp change, holds `Memuat katalog…` until the first snapshot renders, keeps cached rows during a manual retry, shows a recoverable `Muat ulang katalog` error when no rows are cached, and offers `Muat ulang` in the truly-empty state. No layout/token change; no web/API/schema/auth file touched |
| Regression test | **PASS** — `apps/mobile/tests/sync-bootstrap.test.tsx`, 4 tests rendering the real Jual screen + `SyncProvider` over real `node:sqlite`: fresh online sign-in with an empty queue shows `BRK-001 · stok 20` / `Stok server`; offline sign-in makes no request and the first online transition makes exactly one; empty server keeps `Belum ada data`; an upload overlapping the bootstrap snapshot re-fetches stock 19. All four fail with the bootstrap refresh removed; case 4 fails with stale stock 20 if only the join fix is removed |
| Mobile focused gates | **PASS** — `@workshop-pos/mobile` typecheck 0 errors, lint 0 errors/0 warnings, `test:unit` **92 tests / 14 suites**. Workspace-wide `npm run typecheck` also exited 0 |
| Clean-DB + fresh install | **PASS** — `down -v` → migrate → seed (`stock-on-hand 20`) → provision; API `total 1`, `BRK-001` stock 20 in outlet `b0000000-…-0002`. Old app uninstalled (`pm uninstall` → `Success`); debug APK built and `adb install -r` → `Success`; `adb reverse tcp:3000` + `tcp:8081`, Metro with `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000` |
| Device result | **PASS** — Infinix X6882, `adb devices` state `device`, no emulator. Owner sign-in + PIN enrollment with no manual reload and no outlet switch: Jual shows `Outlet Pusat`, `Pemilik: Rina Wijaya`, `Online`, `Kampas rem depan`, `BRK-001 · stok 20`, `Rp 250.000`, `Stok server · 28 Nov 2026 15.46 WIB`. `adb logcat -d -t 400` filtered for RN error/warn/catalog/sync → no matches |
| `bash scripts/check.sh` | **PASS** — exit 0, 266 s, `All gates passed.` Run as `env -u NODE_ENV -u CI bash scripts/check.sh` because the Orca shell exports both; license report, typecheck, lint, `test:unit`, `test:integration`, `test:e2e:web`, and `next build` ran in order. Exact per-suite counts were not captured from this run's tail; the direct mobile run is 92 tests / 14 suites |
| `gitleaks dir .` | **PASS** — gitleaks 8.30.1, exit 0, `no leaks found` (4.87 MB scanned) after deleting the gitignored `apps/web/.next` and generated `apps/mobile/android` build output |
| Docs | `docs/qa/empty-spare-parts-investigation.md` §5.1 scope correction and the §7 follow-up; this section. `README.md` unchanged because the device demo commands did not change |
| Still `NOT VERIFIED` | Real 58/80 mm printing, TalkBack, and tablet layout (the offline sale/payment/sync path is verified in §7.23; the stock-conflict override is verified in §7.24) |

### 7.23 Offline sale/payment/sync — real-device verification (2026-11-28)

Device: Infinix X6882 (Hot 50), Android 14, arm64-v8a, `adb devices` state `device`, no emulator/AVD. Server: local Next.js on `127.0.0.1:3000` through `adb reverse`; clean dev DB (`down -v` → migrate → seed → provision) with 1 outlet, 1 product, 0 orders.

| Step | Observed |
|---|---|
| Fresh login | Owner `Rina Wijaya`, PIN enrollment, Jual `Outlet Pusat`, `BRK-001 · stok 20`, `Rp 250.000`, `Stok server` after bootstrap refresh |
| Go offline | Airplane mode on, Wi-Fi/data off, `adb reverse tcp:3000` removed; UI chip changed to `Offline`, banner shown, stock label became `Stok sementara` |
| Offline sale | Added 1× `BRK-001`; subtotal 250000, PPN 27500, total 277500; cash tender 277500, change 0; local receipt `SALINAN LOKAL — BELUM TERSINKRON` with local reference |
| Local queue | Jual header `Offline: 1 menunggu`; server still `0` orders and no sale ledger row |
| Reconnect | Airplane off, Wi-Fi/data on, `adb reverse tcp:3000` restored; app auto-synced; queue cleared, chip `Online` |
| Server result | 1 order `INV/2026/000001`, status `PAID`, total `277500`, tax `27500`; 1 payment `277500`; stock ledger `STOCK_IN 0→20` then one `SALE_DECREMENT 20→19`; no duplicate order/payment/ledger |
| Not covered | Split/transfer/QRIS payments, real printer output, TalkBack, APK size/cold start, tablet layout (both conflict resolutions are §7.24 and §7.25) |
| Dev caveat | A dev-only LogBox error (`Linking did not produce an initial navigation state`, Expo Router) appeared once after the deep-link launch/payment flow and was dismissed; the sale still completed and synced. Production impact is `NOT VERIFIED`; use a normal cold launch for the next device drill |

### 7.24 Stock-conflict resolution with Owner override — real-device verification (2026-11-28)

Device: same Infinix X6882 / Android 14 (`adb devices` state `device`, no emulator). Server: local Next.js on `127.0.0.1:3000`, LAN fallback on `192.168.1.6:3000`; dev DB retained the §7.23 state (1 `PAID` order, `BRK-001` stock 19).

| Step | Observed |
|---|---|
| Second offline sale | Airplane mode on, Wi-Fi/data off, `adb reverse tcp:3000` removed. Added 1× `BRK-001`, cash tender 277500, local receipt `Struk lokal` / `SALINAN LOKAL — BELUM TERSINKRON` (`LOKAL-GY5FQ6`); server still 1 order |
| Concurrent-stock simulation | Server stock reduced 19→0 by one `ADJUSTMENT` ledger row (`conflict drill: simulate concurrent sale`). This models a second terminal consuming stock; it is not a real second order |
| Conflict surfaced | Reconnected; `Sinkronkan sekarang` reported `1 perlu tinjauan · 1 konflik`; queue row `Perlu tinjauan`, `Stok Kampas rem depan tidak mencukupi: lokal 1, server 0.` |
| Resolution | `Tinjau konflik` showed product/local 1/server 0, collected `Rp 277.500`, and `Uang tetap sah walau stok server berbeda.` Entered reason `Stok fisik sudah habis, pelanggan sudah membayar`, confirmed the override, and the final receipt rendered `INV/2026/000002` with no local-sync marker |
| Server result | 2 orders `PAID`; ledger `SALE_DECREMENT 0→-1` with `override = true` and the reason; audit rows `sync.conflict_raised`, `sync.conflict_resolved_override`, `sync.conflict_override`, and `inventory.sale_decrement` all carry the same sync key/reason; no duplicate order/payment/ledger |
| Observation | The confirmation button renders `SETUJUI OVERRIDE`. This is Android's all-caps dialog-button styling of the source string `Setujui override` (`apps/mobile/app/konflik/[clientKey].tsx`), not a copy/localization defect; `override` is the app-wide term |
| Not covered | Cashier override denial on device, real printer, TalkBack, tablet layout (void/refund and a real concurrent online order are §7.25) |

### 7.25 Real concurrent online order + conflict void/refund — real-device verification (2026-11-28)

Device: same Infinix X6882 / Android 14 (`adb devices` state `device`, no emulator). Server: local Next.js bound to `0.0.0.0:3000`, device on the same Wi-Fi; dev DB retained §7.24 state. Setup added one `STOCK_IN -1→5` ledger row so the race starts with stock 5.

| Step | Observed |
|---|---|
| Offline local sale | Airplane/Wi-Fi/data off. Sold 1× `BRK-001` for `Rp 277.500`; local receipt `LOKAL-4VRTHE`, `SALINAN LOKAL — BELUM TERSINKRON`; queue 1, server unchanged |
| Real concurrent order | Owner web session created and paid `INV/2026/000003` for 5× `BRK-001` (`subtotal 1250000`, `PPN 137500`, `total 1387500`, `CASH`); server stock moved `5→0` through one `SALE_DECREMENT`, no local data involved |
| Conflict surfaced | Network restored. Queue showed `Perlu tinjauan`; `Stok Kampas rem depan tidak mencukupi: lokal 1, server 0.` |
| Void/refund | `Batalkan transaksi` → reason `Stok udah habis terjual di kasir online` (as stored) → confirmation `Transaksi dibatalkan tanpa mengurangi stok. Pengembalian dana Rp 277.500 dicatat sebagai refund.` |
| Final result | Receipt `INV/2026/000004`, `*** DIBATALKAN ***`; the receipt prints no refund line. Jual returned `Online` with `Tidak ada transaksi menunggu.` |
| Refund proof | Device-side evidence of the refund is the pre-commit confirmation (`Pengembalian dana Rp 277.500 dicatat sebagai refund`). The authoritative record is the DB `refunds` row: `CASH 277500`, same order/payment/reason. `Pesanan` lists `INV/2026/000004` as `Dibatalkan` and opens the same void receipt; no separate refund line is rendered |
| Server orders list | The initial viewport showed only the first two cached server rows; scrolling revealed the rest. The cache-order diagnosis is §7.26 — not an API omission |
| Server result | Order `VOID`, total/refund `277500`; payment `CASH 277500`; one refund row for the same payment, method `CASH`, amount `277500`, same reason; ledger stayed at 6 rows, last row is the online order's `5→0` — the void added no stock row |
| Audit | `sync.conflict_raised`, `sync.conflict_resolved_void`, and `sync.conflict_void` carry the same sync key/reason; no `refund.*` audit action was emitted, the refund row is the financial record |
| Observation | ADB text injection stored `udah` instead of the intended `sudah`; recorded as stored. No app-side copy or truncation defect was diagnosed |
| Not covered | Cashier override denial on device, split/transfer/QRIS refunds on device, real printer, TalkBack, tablet layout |

### 7.26 Pesanan server cache visibility — diagnosis (2026-11-29)

| Check | Observed |
|---|---|
| Server API | `GET /api/v1/orders?page=1&pageSize=50` returned all 5 test orders, including `INV/2026/000003`, `INV/2026/000004`, and the diagnostic `INV/2026/000005` |
| Device cache | `cached_orders` held all rows. `listCachedOrders` sorts only by `cached_at DESC` (`apps/mobile/src/db/repository.ts`), and every row in one refresh shares the same `cached_at`; ties are unspecified |
| UI | `Pesanan server` renders all cached rows in a `ScrollView`; only the first two are visible without scrolling. Scrolling revealed the remaining orders, with the newest diagnostic row at the bottom |
| Root cause | Not a missing API record or schema rejection. The viewport plus non-deterministic tie ordering makes the first two cards look like the complete server list; there is no count or “more” affordance |
| Reproduction | A diagnostic online order `INV/2026/000005` was created and paid after the §7.25 drill; it is retained in the dev DB, so the DB now has 5 orders |
| Limit | The cache snapshot at the first observation was overwritten by later refreshes, so the exact 16:56 row set is not recoverable. The viewport/ordering mechanism is reproduced on the current cache (5 rows) and is independent of the row count |
| Recommended fix | Order cached orders deterministically newest-first (for example by the payload `createdAt`) and show a count or scroll affordance. Code is unchanged; the main-branch gate requires a brief and `/new-task` before editing |

### 7.27 Pesanan server cached-order ordering — fix and verification (2026-11-29)

| Check | Observed |
|---|---|
| Fix | `listCachedOrders` (`apps/mobile/src/db/repository.ts`) now reads the outlet's cached rows, sorts by payload `createdAt` newest-first with `cached_at` DESC then `id` ASC as tiebreakers, and applies the existing 50-row limit after the sort. The sort is JS-side so a malformed legacy payload cannot fail the whole read. Cache writes, detail-cache upserts, schema, API, and the Pesanan UI are unchanged |
| Regression test (before) | `npm run test:unit --workspace @workshop-pos/mobile -- tests/cached-orders.test.ts` → **FAIL**, 3 failed / 1 passed. Four rows sharing one `cached_at` returned `order-1..order-4` (insertion order); limit 2 returned `order-2, order-1`; two DBs with reversed insertion of equal `createdAt` returned different orders |
| Regression test (after) | Same command → **PASS**, 5 passed / 5 total (`newest-first`, `limit-after-sort`, equal-`createdAt` determinism across insertion orders, empty/single-row states, malformed-payload resilience) |
| Mobile gates | `npm run typecheck --workspace @workshop-pos/mobile` and `npm run lint --workspace @workshop-pos/mobile` → exit 0; `npm run test:unit --workspace @workshop-pos/mobile` → **PASS**, 15 suites / 97 tests |
| Aggregate gate | `bash scripts/check.sh` → exit 0, `All gates passed` (license, all-workspace typecheck/lint, mobile 97, web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4, integration 173 + 41 + 63, Playwright 65, build). The E2E setup resets the disposable dev DB; a pre-gate `pg_dump` was restored afterward and all 5 orders including `INV/2026/000005` were verified present |
| Device cache data | Infinix X6882 (`adb devices` state `device`, no emulator). The pulled `cached_orders` held 5 rows with one shared `cached_at = 2026-11-28T18:25:03.307Z` and the newest `INV/2026/000005` at rowid 5. Running the shipped `listCachedOrders` against that device cache file returned `INV/2026/000005, 000004, 000003, 000002, 000001` |
| Device access (2026-11-29) | `adb devices -l` → `<redacted>  device usb:2-1.3 product:X6882-OP model:Infinix_X6882 device:Infinix-X6882`; Android 14 (SDK 34); primary user 0 running, plus a secondary user. `com.example.workshoppos` installed for user 0, screen awake, app in the foreground on `MainActivity`. No emulator was used |
| Device cache re-pull (2026-11-29, before unlock) | `adb exec-out run-as com.example.workshoppos cat files/SQLite/workshop-pos.db` → 114,688-byte copy read outside the repo. `cached_orders` held the legacy 5 rows with one shared `cached_at = 2026-11-28T18:25:03.307Z`; rowid insertion order was `INV/2026/000004, 000003, 000002, 000001, 000005`, and the payload `createdAt` values were `09:56:12.544Z, 09:54:21.225Z, 09:43:33.416Z, 09:27:52.052Z, 18:24:45.104Z`, so the newest order sat last. `cache_state.orders` shared the same `cached_at`; `outbox` held 2 `APPLIED` and 1 `VOIDED` terminal rows and no pending sale |
| Local stack (2026-11-29) | `docker compose -f compose.dev.yaml up -d --wait db` → healthy on `127.0.0.1:55432`; a read-only query returned the 5 diagnostic orders (`INV/2026/000005` `PAID` created `18:24:45Z`, then `000004` `VOID`, `000003`, `000002`, `000001`) and no other orders. `GET /api/v1/health` → `{"status":"ok","database":"up"}`. Metro ran with `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`; `adb reverse` mapped `tcp:3000` and `tcp:8081` |
| Device unlock (2026-11-29) | The app opened on `Perangkat terkunci`; the founder did not know the PIN or password, then approved provisioning a disposable credential. `WP3_TEST_PASSWORD=… npm run provision:seed --workspace @workshop-pos/auth` → `users=4 credentials_created=0 credentials_updated=4` against the dev DB only (value never recorded). Sign-in as `owner@example.com` through `Lupa PIN? Masuk dengan kata sandi` succeeded and enrolled a fresh 6-digit device PIN. The fallback runs `forgetDevice` → `clearPersonalCaches`, which deletes `cached_orders`, so the on-screen list below came from a fresh server refresh |
| Device UI order (2026-11-29) | **PASS**. `Pesanan server` showed `INV/2026/000005` (Dibayar, Rp 277.500), `INV/2026/000004` (Dibatalkan, Rp 277.500), `INV/2026/000003` (Dibayar, Rp 1.387.500), `INV/2026/000002` (Dibayar, Rp 277.500), `INV/2026/000001` (Dibayar, Rp 277.500) — newest first, each exactly once. One swipe brought `000001` fully above the tab bar; no card was clipped, duplicated, or missing |
| Device persistence (2026-11-29) | **PASS**. The same five-card order appeared after leaving and reopening the tab, after `adb shell am force-stop com.example.workshoppos` + `am start -n com.example.workshoppos/.MainActivity` + PIN unlock, and in the app's offline state (`cmd connectivity airplane-mode enable`, `svc wifi disable`, `svc data disable`; `Active default network: none`, `ping 1.1.1.1` → `Network is unreachable`), including a cold offline relaunch that showed the `Anda offline` chip and `Anda offline. Daftar berikut berasal dari data terakhir yang dimuat…` above the same list. The API port stayed reachable over USB (`adb reverse` mapped `tcp:3000`), so this proves the offline UI path rendering from SQLite, not server unreachability. Networking was restored (`airplane_mode_on=0`, default network back) and the order did not change |
| Device cache after refresh (2026-11-29) | The sign-in/reconnect refresh rewrote `cached_orders`: 5 rows sharing one `cached_at` (`2026-11-28T19:08:44.897Z` at first capture; `19:13:00.134Z` after the reconnect refresh, still that value when re-pulled at the end of the drill), rowids 1–5 in `000005, 000004, 000003, 000002, 000001` order. `outbox` stayed 2 `APPLIED` + 1 `VOIDED` with no pending sale, and the dev DB still held exactly 5 orders |
| Sort-vs-insertion limitation | The legacy cache above (newest stored last) was the discriminating case, but the mandated password fallback deletes `cached_orders`, and the fresh cache is insertion-ordered, so the on-screen view alone cannot separate the JS sort from insertion order. That distinction stays proven by the mobile regression test and by the legacy pulled cache; rebuilding a scrambled cache on the device would require mutating app data, which this task excludes |
| Not covered | iOS; TalkBack ordering announcement; the Mechanic-filtered list on device; the loading, empty-server-list, one-row, and fetch-error states on device (only the five-row fresh cache and the offline read were exercised; the repository test covers empty/single-row at the read level only); long-payload or narrow-screen overflow stress beyond the five-card scroll; and an on-device recreation of the legacy insertion-order cache |
| Preserved behavior | The regression suite covers the empty and single-row states ([] and the single row). The on-screen list was read after refresh, remount, relaunch, and offline; the Mechanic filter plus `orderListItemSchema` validation still run after it on unchanged screen code. The Mechanic view itself remains **NOT VERIFIED** on device. No count, scroll hint, pagination, schema, API, cache-pruning, or application-code change was made |

### 7.28 Documentation governance closeout — DEC-0025 and multi-outlet plan (2026-11-29)

| Check | Observed |
|---|---|
| Task class | Docs-only, `standard`; no code, schema, migration, seed, test, CI, hook, dependency, or deployment change |
| Files changed | `docs/ops/decision-policy.md`, `docs/plan/work-packages.md`, `docs/STATUS.md` only (`git diff --stat`: 3 files) |
| DEC-0025 recorded | Summary row and detailed entry in `docs/ops/decision-policy.md` §7: Tier 3, decider Founder, approver Founder, status `approved` (product direction), implementation **not started**; links ADR-0002, PRD 1.2-draft §2.5, and STATUS §5 |
| Work packages | WP1–WP9 history retained; WP2/WP5 and the traceability rows marked superseded by ADR-0002/PRD 1.2-draft; §2b records P1–P7, marks P1/P2 **sensitive**, requires one brief per phase, and states none started |
| Contradiction scan | No unlabeled business-wide plate or Owner/Admin business-wide history rule remains in the three owned docs; every remaining mention is labeled historical/superseded. Stale text outside ownership is listed in §6 and must be revised by its owners before P1 |
| Decision review | `decision-reviewer` verdict **APPROVE**, no required corrections; Tier 3 confirmed; no unresolved Tier 3 item requiring a founder `ask` |
| Diff hygiene | `git diff --check` exited 0. No application tests, `scripts/check.sh`, migration, deployment, or production action was run or claimed |

### 7.29 P1 multi-outlet schema and constraints (2026-11-29)

| Check | Observed |
|---|---|
| Task class | `sensitive`; database schema/migration, cross-outlet referential integrity, customer/vehicle write paths. Brief: `.brief/p1-multi-outlet-schema-constraints.md` (untracked) |
| Schema | `customers.outlet_id` and `vehicles.outlet_id` are `uuid NOT NULL` with `ON DELETE RESTRICT` foreign keys to `outlets(id)`. Added `customers_outlet_id_id_unique`, `vehicles_outlet_id_id_unique`, `vehicles_outlet_id_normalized_plate_unique` (replaces the business-wide plate key), composite FKs `vehicles_outlet_id_customer_id_customers_fk`, `orders_outlet_id_customer_id_customers_fk`, `orders_outlet_id_vehicle_id_vehicles_fk`, and outlet indexes for customer phone/name, vehicle customer, and order customer/vehicle. The three redundant single-column customer/vehicle FKs were replaced by the composite keys; no referential strength was dropped (the composite key includes `id`) |
| Migration | `packages/db/drizzle/0004_p1_outlet_ownership.sql` (journal idx 4). A fail-closed `DO` block counts `public.customers`/`public.vehicles` first and raises a `P2` reset/reseed message when either is non-empty; it never invents an outlet, deletes rows, or backfills. Drizzle runs the file in one transaction, so a preflight failure leaves the prior schema intact. `drizzle-kit generate` reports **no schema drift** after the manual SQL edit |
| Fresh migration | Reset the disposable `workshop_pos_test` schema and applied all five migrations: 23 base tables, the nine existing guard triggers, and `drizzle.__drizzle_migrations` count = 5. Second run is a no-op |
| Non-empty behavior | On a true `0003`-shaped schema rebuilt from the real `0000`–`0003` files, inserted one legacy customer and vehicle (no outlet columns existed), then ran the real `0004` artifact: aborted with `P0001`, `P1 outlet-ownership migration aborted … Reset and reseed … P2`, and `information_schema` showed no `outlet_id` column on either table. A reviewer additionally exercised the real `drizzle-kit migrate` journal path on a throwaway database and observed the same fail-closed result. No production or development (`workshop_pos`) database was migrated |
| Constraint tests | New `packages/db/tests/outlet-ownership.integration.test.ts`: same plate at two outlets succeeds; duplicate plate inside one outlet `23505`; vehicle→other-outlet customer `23503`; order→other-outlet customer `23503`; order→other-outlet vehicle `23503`; null order references valid; missing `outlet_id` `23502`; `pg_constraint` shows all three composite FKs `MATCH SIMPLE`/`ON DELETE RESTRICT`, both `(outlet_id,id)` unique targets, and the per-outlet plate unique; deleting a dedicated outlet that still owns a customer raises `23001` naming `customers_outlet_id_outlets_id_fk`. Focused DB run: **4 files / 30 tests passed** (`migrations`, `schema`, `outlet-ownership`, `seed`) |
| Write paths | `createCustomer`/`createVehicle` stamp the session's active outlet (first outlet in scope as the mobile sign-in fallback; no scope → `FORBIDDEN`) and tag the create audit row with it. `updateCustomer`/`updateVehicle` resolve the row inside the active outlet and tag the update audit row; another outlet's row answers `NOT_FOUND`. Vehicle customer lookup and duplicate-plate lookup are outlet-scoped, so the same plate can be created at two outlets and a duplicate inside one outlet still answers `reused`/`CONFLICT` |
| Web tests (focused) | `customers-vehicles.integration.test.ts` 28 passed (same-plate-two-outlets, active-outlet stamping, cross-outlet edit rejection, and cross-outlet-customer cases added); `orders.integration.test.ts` + `sync.integration.test.ts` + `reports.integration.test.ts` included in the **102 passed** across the four affected web files |
| Seed | `SEED_CUSTOMER`/`SEED_VEHICLE` carry `SEED_OUTLET_ID`; seed remains single-outlet and idempotent, and its guard tests pass |
| Typecheck / lint | `npm run typecheck` and `npm run lint` green after the final focused edit |
| Review | Read-only `reviewer` verdict **APPROVE**; one priority-2 test-quality finding (the seeded-outlet delete test could pass on an older FK) repaired with `pg_constraint` assertions and a dedicated-outlet delete case. Read-only `security-reviewer` verdict **APPROVE**; no blockers, and its non-blocking notes (stale audit comments, missing stamping/cross-outlet tests) were repaired. `completion-auditor` verdict **complete**, pending only the deliberately deferred aggregate gate |
| Not started | P2 reset/reseed not executed in P1 (executed later, §7.30); P3 read scoping, P4 web UI, P5 mobile cache/switch, P6 transfer, P7 reports/exports unchanged. No transfer table, ledger type, UI, mobile, report, realtime, or read-scoping behavior added |
| NOT VERIFIED | Browser/real-device UI (no P1 UI surface); development `workshop_pos` migration (deliberately fail-closed until P2 reset); a production migration (none attempted) |
| Aggregate gate | `WP_CI=1` with `DATABASE_URL`/`INTEGRATION_DATABASE_URL` pointing at a throwaway PostgreSQL 19 container on `127.0.0.1:55433` (fresh `workshop_pos` and `workshop_pos_test`, not the development database): `bash scripts/check.sh` exited 0 with final line `All gates passed.` The script ran license report → typecheck → lint → unit → integration → Playwright E2E → build. `scripts/ci-local.sh` was not run. The E2E reset applied only to that throwaway container; the local development database on `:55432` was neither reset nor migrated |

### 7.30 P2 multi-outlet development reset and reseed (2026-11-29)

| Check | Observed |
|---|---|
| Task class | `sensitive` local data preparation; destructive reset of the disposable development database. Brief: `.brief/p2-multi-outlet-reset-reseed.md` (untracked). No application code, schema, migration, seed, test, CI, dependency, ADR/PRD/decision-policy/work-package, or brief change; only this page was edited |
| Preflight target | Compose project `workshop-pos-dev`, service `db`, container `workshop-pos-dev-db-1` (`postgres:19-alpine`), loopback mapping `127.0.0.1:55432->5432`, database `workshop_pos`, session user `workshop`. `DATABASE_URL` parsed to `postgresql://…@localhost:55432/workshop_pos` (password not printed). No staging or production connection string existed in the environment or container. The unrelated `posafecto` PostgreSQL on `127.0.0.1:5435` was not addressed |
| Disposability proof | Pre-reset inventory: 1 business, 1 outlet, 1 settings, 4 users, 4 staff-outlet rows, 1 product, 1 service, 1 customer, 1 vehicle, 8 stock-ledger rows, 5 diagnostic orders (the 2026-11-28 drills in §7.25–§7.27), 5 order lines, 5 payments, 1 refund, 13 audit rows, 3 sync keys, 4 device tokens. Counts of non-seed businesses and non-seed users were 0; every user email used `example.com`; the only customer was seed id `d0000000-0000-4000-8000-000000000001`; every order referenced the seed outlet. The pre-P1 schema had no `customers.outlet_id`. All data was seed/synthetic or local diagnostic; no real customer or non-seed business row was found, so the reset proceeded |
| Backup | `pg_dump -U workshop -d workshop_pos -Fc` written outside the repository (private temporary directory, mode 700). Size **109,381 bytes**; SHA-256 **`b9dec6c26fb14b1cb8567cfdde1312328321922207d49b614588cf913d34f2f9`**. `pg_restore -l` listed 235 entries. Readability was proven by restoring into a scratch database: 5 orders, 1 customer, 4 users, then the scratch database was dropped. Restore command: `pg_restore -U <db-user> -d workshop_pos --no-owner --no-privileges <backup-dir>/workshop_pos_pre_p2.dump`. The dump was not committed and no plaintext dump remains in the repository |
| Reset | `docker compose -f compose.dev.yaml down -v` removed the only running service's container `workshop-pos-dev-db-1` (the `web` service is declared but was not running), volume `workshop-pos-dev_workshop_pos_dev_db`, and network `workshop-pos-dev_default`; `docker compose -f compose.dev.yaml up -d --wait db` recreated them healthy on `127.0.0.1:55432`. Public schema after reset: 0 tables |
| Migration | `npm run db:migrate` → `migrations applied successfully!`. `drizzle.__drizzle_migrations` count = **5**, `created_at` range `1795675798481 .. 1795898793065`, matching journal indexes 0–4; the last value is `0004_p1_outlet_ownership`. Public schema: 23 tables |
| Schema constraints | `customers.outlet_id` and `vehicles.outlet_id` are `uuid` with `is_nullable = NO` plus `NOT NULL` constraints. Present: `customers_outlet_id_id_unique`, `vehicles_outlet_id_id_unique`, `vehicles_outlet_id_normalized_plate_unique` on `(outlet_id, normalized_plate)`, and composite FKs `vehicles_outlet_id_customer_id_customers_fk`, `orders_outlet_id_customer_id_customers_fk`, `orders_outlet_id_vehicle_id_vehicles_fk` referencing `(outlet_id, id)` with `ON DELETE RESTRICT`. The three old single-column customer/vehicle FKs and `vehicles_business_id_normalized_plate_unique` were absent (count 0) |
| Seed | `npm run db:seed` reported **1 business, 1 outlet, 1 settings, 4 users, 4 staff-outlet rows, 1 product, 1 service, 1 customer, 1 vehicle, 1 opening ledger row, stock-on-hand 20**. SQL counts: orders 0, order lines 0, payments 0, refunds 0, audit 0, sync keys 0, device tokens 0. Customer, vehicle, product, service, settings, ledger, and all four staff-outlet rows carry seed outlet `b0000000-0000-4000-8000-000000000002` |
| Idempotence | A second `npm run db:seed` printed the same counts. A row fingerprint over ids and business columns (excluding `updated_at`, which the upsert intentionally refreshes) was unchanged: `ef151e6504893f46578e7f435dca651c`. No duplicate rows or new orders appeared |
| Provisioning | `WP3_TEST_PASSWORD=<disposable-per-run> npm run provision:seed --workspace @workshop-pos/auth` (password generated in-process, never written or printed) → `users=4 credentials_created=4 credentials_updated=0 usernames_set=4`; a later smoke rerun reported `credentials_updated=4`. No production override, no `NODE_ENV=production`, and no credential in this page or repository |
| Health and login smoke | `GET /api/v1/health` → HTTP 200 `{"status":"ok","database":"up","migration":"1795898793065"}`. `POST /api/v1/auth/login` as the synthetic `owner` account → HTTP 200, `role=OWNER`, `activeOutletId=b0000000-0000-4000-8000-000000000002`, outlet scope 1, `manage_outlets` allowed. Authorized `GET /api/v1/outlets` → HTTP 200, one outlet (`Outlet Pusat`, active). Only status/role/count fields were printed; email, phone, password, PIN, session cookie, and cookie files were never echoed and were deleted after the smoke |
| Final data state | Outlets 1, orders 0; no diagnostic order or second outlet was created. Auth rows created by the smoke: 4 credential accounts, 2 sessions, 4 login-attempt records. No application test or `scripts/check.sh` run was required or executed because no code changed |
| Review | Read-only `security-reviewer` verdict **APPROVE**: destructive boundary confined to Compose project `workshop-pos-dev`; backup checksummed outside the repo with no dump in any checkout; restore command path-free; no credential, PIN, token, cookie, or customer PII in the page or diff; synthetic `example.com` fixtures; no staging/production connection string; no prune or `volume rm`. `completion-auditor` verdict **complete**: all ten acceptance criteria pass, no blocking omissions, and the change set is commit-ready as a single local docs commit. |
| Not started | P2 created no P3 read/write scoping, P4 web UI, P5 mobile cache/switching, P6 stock transfer, or P7 reports/exports behavior. P3–P7 remain **not started**; the M1 legacy-split contingency was not attempted |
| NOT VERIFIED | Browser UI and mobile/real-device flows (not required by P2; no UI behavior changed); a restore rehearsal beyond the safety-dump readability check; staging/production (deliberately untouched); P3–P7 behavior (not implemented) |

### 7.31 P3 multi-outlet read/write scoping and denial matrix (2026-11-29, branch `feat/p3-outlet-scope`)

| Check | Observed |
|---|---|
| Task class | `sensitive` API/service authorization. Brief: `.brief/p3-multi-outlet-read-write-scope.md` (untracked). No schema, migration, seed, contract, UI, mobile, transfer, report-format, realtime, CI, or dependency change |
| Central helper | New `apps/web/lib/outlet-scope.ts`: `requireActiveOutlet` resolves exactly one outlet from the session active outlet, requires it to be assigned and still active in `outlets`, and returns a single-outlet `OutletScope`; `assertRequestedOutletIsActive` rejects a caller-supplied outlet that differs from the active outlet (assigned mismatch audited + `403`, unknown outlet `404`); `recordCrossOutletDenial` audits; `denyForeignRecord` audits then throws the caller's generic not-found. Repeated misses are throttled by a bounded in-process budget per actor + action (5 in 10 minutes, 10,000-key cap, the same pattern as the login IP throttle) and answer `429` with `retryAfterSeconds`. The founder chose this oracle-safe mechanism over the brief's audit/DB wording on 2026-11-29 (interactive decision), because an audit-derived counter would make `429` an existence signal. The budget is charged after the active-outlet lookup fails and before the foreign-row lookup/audit, so absent and other-outlet ids share the identical `404 … 429` sequence; an audit-derived counter was rejected because only foreign ids would reach it and the `429` itself would become an existence oracle. No Redis, no new table, and throttled attempts write no audit row |
| Services changed | `customer-service.ts` (list/search/vehicle count/detail/create/update/anonymize/personal-data export), `vehicle-service.ts` (list/search/detail/create/update/history scope), `order-service.ts` (list/detail/receipt data/order create/update/lines/transitions/payments/corrections/void/offline sync/technician picker), `report-service.ts` (every report read and requested outlet), `export-csv.ts` (report CSV via the report service; stock-ledger outlet resolution), and `apps/web/app/api/v1/sync/_lib/sync-service.ts` (web sync apply/replay/conflict resolve/conflict list now compare the body and stored key against the active outlet instead of rewriting the active outlet from the body). Customer/vehicle joins inside order detail, customer export, and vehicle history now carry the outlet predicate; `scopeOf` in the order service is a single active outlet |
| Active-outlet rule | Owner/Admin have no business-wide read. `listCustomers`/`listVehicles`/`listOrders`/`listSyncConflicts` return only active-outlet rows and counts; `getCustomer`/`getVehicle`/`getOrderDetail`/`getVehicleHistory` query the active outlet first. A missing, unassigned, or deactivated active outlet reaching a P3 service is denied (`FORBIDDEN`) rather than widened to another assigned outlet. A requested report/history/ledger outlet and a sync body/key outlet must equal the active outlet; the sync wrapper no longer rewrites the active outlet from the body |
| Non-disclosing denial | A direct customer/vehicle/order id in another outlet returns the same `NOT_FOUND` status, code, and message as a random absent id (`Pelanggan tidak ditemukan.`, `Kendaraan tidak ditemukan.`, `Transaksi tidak ditemukan.`); the foreign row is detected only to write the denial audit, and its name, phone, plate, total, or other content never enters the response or audit payload. Once the miss budget is exhausted, an absent id and a foreign id both answer the same `429` message and `retryAfterSeconds`. Cross-outlet customer/vehicle association on order create/update/offline sync answers the same validation message as a missing id and performs no write. Role denials that the PRD requires (for example a Mechanic not assigned to an in-outlet order) remain distinct; a foreign order still answers `NOT_FOUND` before the Mechanic check |
| Audit + rate limit | Every cross-outlet denial is appended with actor, denied action, entity type/id, requested outlet id, timestamp, and a `cross-outlet <action>` reason. The denial audit is written through the root database, outside the caller's transaction, so a rolled-back mutation cannot erase it (payment lookups pass the root database explicitly). Repeated misses by one actor for one action return `429 RATE_LIMITED` with a generic Indonesian message and `retryAfterSeconds`; the blocked attempt is not audited. Audit rows contain no other-outlet PII |
| Path note | The brief's 7.31 scope names the customer/vehicle/order/report/history services and the scope helper. `export-csv.ts` (ledger read model) and `sync-service.ts` (web body/replay/conflict wrapper) were also touched because leaving them unscoped would keep the exact cross-outlet read/write paths the brief's acceptance criteria forbid; both changes are limited to active-outlet resolution, not presentation or transfer |
| Denial matrix test | New `apps/web/tests/outlet-scope.integration.test.ts`, 7 tests over two outlets with the same plate: list/search isolation (customers, vehicles, orders); absent-vs-foreign equivalence for customer, vehicle, and order ids; Owner and Admin without switching denied and succeeding after an active-outlet switch; vehicle history per active outlet plus a denied other-outlet filter; report and report/ledger CSV scoping; cross-outlet write/association rejection with unchanged rows and audit rows; and a throttle test where the sixth foreign miss returns `429` with exactly five audit rows and an absent id then returns the same `429`. All 7 passed. `sync.integration.test.ts` additionally covers a web sync body write and a B-key replay from active A denied with no new order, and the conflict list scoped to the active outlet for web and bearer |
| Updated tests | Existing tests contradicted by the new rule were corrected, not weakened: owner history now requires a switched context, the business-wide history expectation is now per active outlet, the foreign order read expects `NOT_FOUND` with the absent-id message, the 80 mm receipt test switches the active outlet, the second-outlet report test switches the active outlet, and one audit-count assertion now counts the same action/entity scope it compares. Money, stock, idempotency, void/refund, offline-sync, catalog/inventory, and report suites were not changed to hide old behavior |
| Focused tests | `npx vitest run --config vitest.integration.config.ts` for `outlet-scope`, `customers-vehicles`, `orders`, `reports`, `sync`, `catalog-inventory`, and `api-route-guards`: **7 files / 183 tests passed**. `npm run test:unit`: **32 files / 480 tests passed** (web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4). `npm run typecheck` and `npm run lint` green after the final focused edit |
| Review | Read-only `security-reviewer` **APPROVE** after repair: sync body/replay/conflict-list scoping, the oracle-safe miss budget, sync denial budgeting, and the explicit payment audit handle all verified; the process-local budget was then confirmed by the founder on 2026-11-29. Read-only `reviewer` **CHANGES REQUIRED** initially for a rolled-back offline-sync denial audit; repaired with `OfflineSaleOptions.denialDb` and root-database audits, and its focused re-review reported the blocker resolved with no new blockers and no further gaps. Read-only `completion-auditor` **complete**: every acceptance criterion mapped to code/tests, no blocking omission, only the pre-existing `docs/plan/work-packages.md` P1–P7 label (excluded path) and the disclosed residuals |
| Aggregate gate | **Two `scripts/check.sh` attempts were run on the frozen candidate.** The first exited non-zero: 62 E2E passed and 13 failed because the new spec ran first, its then-`Outlet …` fixtures sorted before `Outlet Pusat`, later owner sessions bootstrapped a created outlet, and the resulting foreign lookups exhausted the P3 scope-miss budget (`429`). The fix (no product change) was to run the spec last (`zz-`), name its outlets `Zona …` so they sort after `Outlet Pusat`, and use a fresh single-outlet Mechanic so the auth lockout fixture cannot affect it. The `zz-` filename is deliberate and must stay last for the shared-database suite. The second attempt exited 0 with final line `All gates passed.` (license report → typecheck → lint → unit → integration → Playwright E2E → build). `scripts/ci-local.sh` was not run. The first run failed only on a superseded E2E assertion (`Menampilkan riwayat semua outlet.`), corrected to the per-active-outlet copy plus a negative assertion; the second run passed 64/65 E2E with one cold-compile 10 s timeout in `orders-payments` (the same test passed standalone in 18 s); the third run passed the whole gate. Pre-gate development-DB safety dump: 104,023 bytes, SHA-256 `2f8a4879e019666dabab7f3ede43cbffb6f3f60b879ddd07d72e48c76594967f`, 246 TOC entries; restored after the gate and verified at the P2 fixture state (1 outlet, 4 users, 1 customer, 1 vehicle, 0 orders/audit, 5 migrations). No staging/production database was touched |
| Not started | P4 web active-outlet UI, P5 mobile cache/switch, P6 manual transfer, and P7 report/export presentation remain **not started**. No schema, migration, seed, contract, UI, mobile, transfer, realtime, or CSV-format change was made |
| NOT VERIFIED | Browser and real-device UI behavior (P3 changes no visual surface); mobile cache purge (P5); transfer (P6); production/staging deployment (none attempted); a consolidated all-outlet report (deliberately absent). Residual service-edge risks at the time: auth session resolution (`pickActiveOutletId`) could re-pin a missing/deactivated active outlet before a P3 service saw it — **closed 2026-11-29 in §7.32**; remaining are the process-local miss budget per instance and the foreign-vs-absent latency difference |

### 7.32 P3 residual — active-outlet session fail-closed (2026-11-29, branch `fix/auth-no-active-outlet-repin`)

| Check | Observed |
|---|---|
| Task class | `sensitive` auth/session and outlet authorization. Brief `.brief/auth-active-outlet-no-repin.md` (untracked). The founder approved an interactive scope extension on 2026-11-29 to close the two non-UI services that still widened a null active outlet; UI remains P4 |
| Resolution rule | `resolveStoredActiveOutletId(requested, outletIds)` in `packages/auth/src/guard.ts` returns `requested` only when it is an active outlet assigned to the actor's resolved scope; otherwise it returns `null`. Guard resolution never selects an outlet. Only login/session creation bootstraps the first active assigned outlet (`packages/auth/src/login.ts` mobile token; `packages/auth/src/config.ts` session `create.before`). A valid stored outlet is preserved unchanged |
| No re-pin | Bearer resolution no longer calls `pinDeviceTokenOutlet`; web resolution writes only `expiresAt`/`updatedAt` on the sliding-touch branch. A missing, unassigned, or deactivated stored outlet leaves `session.active_outlet_id` / `device_tokens.outlet_id` untouched across requests. `switchActiveOutlet` is the only writer (audited `session.outlet_switched`) |
| Recovery | A null or unassigned stored outlet with one remaining assigned outlet may now switch to that outlet; the single-outlet refusal applies only when the caller already sits on its single valid outlet. Unassigned targets remain an audited `403` and unknown targets `404` |
| Scoped denial | `requireActiveOutlet` denies a null or unassigned active outlet. `catalog-service.ts` and `inventory-service.ts` `scopeOf` no longer fall back to `outletIds[0]`; they deny `FORBIDDEN` and keep the no-assignment message when scope is empty. This covers catalog reads, product/service writes, stock reads, and stock writes |
| Matrix tests | 9 new auth integration tests: web and bearer deactivated stored outlet (two requests null, pin unchanged, then single-remaining-outlet switch recovery); web and bearer unassigned stored outlet (two requests null, pin unchanged, switch to a second outlet, reload); valid outlet preserved with no session touch; fresh login/session creation bootstrap; null-stored session/token never bootstrapped; scoped read denied through `requireActiveOutlet` with unchanged session; no-assigned-outlet unauthenticated. 1 new catalog/inventory test: null-active and unassigned-active contexts deny `listCatalog`, `listInventoryProducts`, `listLowStock`, `recordStockIn`, and `updateProduct`, with unchanged product price and ledger row count |
| Focused tests | auth unit 4 files / 208 tests passed; auth integration 1 file / 50 tests passed (9 new); catalog/inventory integration 1 file / 21 tests passed (1 new); `npm run typecheck` and `npm run lint` for `@workshop-pos/auth` and `@workshop-pos/web` green |
| Review | Read-only `reviewer` **CHANGES REQUIRED** initially for a single-outlet recovery dead end; repaired in `switchActiveOutlet`, and its focused re-review returned **APPROVE** with no remaining blocker. Read-only `security-reviewer` **APPROVE**: no live unauthorized cross-outlet path; residuals below. Read-only `completion-auditor` **complete** after independently re-running the focused suites, checking every acceptance criterion against code/tests, confirming no CI/dependency/schema/UI change, and verifying the P4 page fallbacks remain honestly disclosed |
| Aggregate gate | `bash scripts/check.sh` on the frozen candidate exited 0 with final line `All gates passed.` (license report → typecheck → lint → unit → integration → Playwright E2E → build). Typecheck and lint passed for all 8 workspaces. Unit: 32 files / 480 tests (web 125, auth 208, contracts 77, core 55, db 11, design-tokens 4). Integration: 16 files / 307 tests (web 8/185, auth 1/50, db 7/72). Playwright: 65 passed. Build compiled successfully. `scripts/ci-local.sh` was not run; no CI path changed. No staging or production database was touched |
| Not started | P4 web active-outlet UI/label/picker/redirect and P5 mobile cache/switch remain **not started**. No schema, migration, seed, contract, UI, mobile, transfer, or CI change |
| NOT VERIFIED | Browser and real-device behavior (no visual surface changed). P4 page-level fallbacks remain: `orders/new/page.tsx` synthesizes `outletIds[0]` for read-only catalog, vehicle, technician, and settings rendering, while `reports` and `settings` pages fall back to `outlets[0]` for display. `POST /api/v1/orders` and the scoped services re-resolve and fail closed, so no wrong-outlet write occurs. Printer/TalkBack and production/staging remain outside this task |

### 7.33 P4 web active-outlet UI and page scope (2026-11-29, branch `feat/p4-web-outlet-ui`)

| Check | Observed |
|---|---|
| Task class | `sensitive` outlet authorization presentation. Brief `.brief/p4-multi-outlet-web-ui.md` (untracked). Presentation and navigation only; P3 remains the API/session authority. No mobile, transfer, report/export calculation, CSV format, schema, migration, seed, contract, auth, API scoping, CI, dependency, ADR/PRD, or `.brief/` change |
| One active-outlet control | `BackOfficeShell` is the only outlet control. Expanding the legacy WP3 `SessionBar`/`AppBar` convention is removed (`components/auth/AppBar.tsx` and `SessionBar.tsx` deleted, their unused `wp3-appbar`/`wp3-session` CSS removed, and the users/outlets wrappers dropped). `resolveActiveOutlet` returns an outlet only when the server id matches one of the session's active assigned outlets; it never falls back to `outlets[0]` |
| States | Multi-outlet: labelled select with the server value. Single outlet: the name as text, no disabled switcher. Null/unavailable: explicit "Outlet aktif tidak tersedia" block in the rail with a disabled-placeholder recovery select; no scoped page data. Zero assignment: plain label span and "Hubungi Pemilik atau Admin" copy (the authenticated page state is unreachable because `resolveAuth` deletes the session when the scope has no outlets). Pending: select disabled, `aria-busy`, visible "Mengganti outlet aktif…" and `aria-describedby`; success: live-region announcement plus an 8-second, dismissible confirmation; failure: inline `role="alert"` with rollback to the server value and a retry path. The <1024 drawer gets its own inline feedback with `role=alert/status`; the root keeps always-mounted polite/assertive regions for desktop |
| No stale rows | The displayed outlet stays the server value until the refreshed payload adopts the target, so old rows are never relabelled. `SaleScreen` is keyed by the outlet id (cart/vehicle/technician/search reset on switch); `SettingsForm` is keyed by `settings.outletId` (fields remount instead of carrying the previous outlet's values into a save). Reports ignore `?outletId=` and pass only the active outlet; the report filter shows a static outlet name instead of a dead select; `ReportNav` no longer propagates `outletId`. E2E proves a seed product disappears/reappears on catalog switch, a cart empties on `/orders/new`, and settings show/save the new outlet's tax (15 vs 11) |
| Page fallbacks removed | `orders/new` no longer uses `authContext.outletIds[0]` and returns the explicit unavailable state before loading catalog/vehicles/technicians. `reports` no longer uses `outlets[0]`; `settings` no longer uses `outlets[0]` or `?outletId=` and loads only the active outlet. Home, shell, and the listed pages never synthesize a first outlet |
| Accessibility & responsive | Active outlet is text/native-select state with a programmatic label; switch announced through live regions; drawer feedback lives inside the Radix dialog because outside nodes are `aria-hidden`; 44 px select/value/dismiss targets; long names truncate with `text-overflow: ellipsis` and the full value in `title`/option text; collapsed-rail label names the current outlet. Playwright checks `/`, `/orders/new`, `/reports`, and `/settings` at 320/390/768/1024/1440 with a 120-character outlet name and zero horizontal overflow; `.bo-stack { grid-template-columns: minmax(0, 1fr) }` closes a long-name grid blowout on `/reports` |
| Focused tests | `npx playwright test zz-active-outlet.spec.ts` — **10 passed** (multi-outlet switch with delayed pending state, catalog no-stale rows, failure rollback + retry, single-outlet Cashier/Mechanic, cross-outlet absence, null active outlet + report/orders unavailable + axe + recovery, deactivated active outlet recovery, 320–1440 responsive, in-drawer 500 feedback, settings remount, sale-draft reset, single-outlet long name). The file runs last (`zz-`) and names its outlets `Zona …` so the shared-database owner bootstrap (`scope.outlets[0]` by name) still starts every other file on `Outlet Pusat`; the Mechanical fixture is a fresh single-outlet user because the auth lockout suite locks the seed Mechanic. Affected existing specs (`outlets`, `a11y`, `reports-audit-settings`, `home`) — **12 passed**; axe sweep is **0 violations across 14 back-office routes** (now including `/orders/new`) plus the two null-state pages in the P4 spec. Web unit — **13 files / 128 tests passed** (3 new active-outlet resolution/state tests). `npm run typecheck --workspace @workshop-pos/web` and `npm run lint --workspace @workshop-pos/web` green |
| Review | `designer` design-quality gate: initial **CHANGES REQUIRED** (drawer feedback/announcement unreachable, outlet not named on `/orders/new` below 1024, zero-assignment copy/first-run state, static-name ellipsis, dead report filter, banner lifetime); blocked-items repaired and focused re-review returned **APPROVED** with no blockers. Read-only `reviewer`: initial **CHANGES REQUIRED** for a latched switch target that could produce a phantom pending/error after an external active-outlet change; repaired by keying pending to the pre-switch server value, and re-review returned **APPROVE** with no blockers. Read-only `security-reviewer`: initial **CHANGES REQUIRED** for stale `SettingsForm` and `SaleScreen` state surviving `router.refresh()` (wrong-outlet save and wrong-outlet draft/mechanic association); both fixed by per-outlet remount keys with regression tests, and re-review returned **APPROVE**. Residual non-blocking: P3-owned business-wide `requireTechnician` and settings service batching remain out of P4 scope; a multi-tab switch-back within 8 seconds can re-show the transient confirmation |
| Aggregate gate | `bash scripts/check.sh` on the frozen candidate exited 0 with final line `All gates passed.` (license → typecheck → lint → unit → integration → Playwright E2E → build). License: no disallowed runtime license. Unit: mobile 15 suites/97, web 13/128, auth 4/208, contracts 6/77, core 6/55, db 2/11, design-tokens 1/4. Integration: web 8/185, auth 1/50, db 7/72. Playwright: **75 passed**. Build compiled successfully. `scripts/ci-local.sh` was not run because no CI path changed. The first gate attempt failed on E2E test-data ordering (the P4 file ran first, created outlets sorting before `Outlet Pusat`, changed later files' bootstrap outlet, and the resulting foreign lookups exhausted the P3 scope-miss budget with `429`); the fix was the last-running `zz-` name, `Zona …` outlet names, and a fresh Mechanic, after which a full E2E run passed 75/75 before the gate |
| Not started | P5 mobile outlet switch/cache purge, P6 manual transfer, and P7 report/export calculation or CSV format remain **not started**. No mobile, transfer, report-format, schema, auth, API-scoping, CI, or dependency change was made |
| NOT VERIFIED | Real mobile/device classes (P5), real screen-reader announcement (code uses persistent live regions; no AT session was run), dark-theme full-app screenshots, and production/staging deployment. No secrets, PII, local machine paths, or unrelated changes were added |

### 7.34 P5 mobile outlet switch and cache isolation (2026-11-29, branch `feat-p5-mobile-outlet-cache`)

| Check | Observed |
|---|---|
| Task class | `sensitive` mobile personal-data caches, outlet authorization, offline queue preservation, shared-device switching. Brief `.brief/p5-multi-outlet-mobile-switch.md` (untracked). Mobile provider/db/cache/UI/tests and this section only; no web, API/service, schema/migration/seed/contracts, auth-server, transfer (P6), report/export (P7), printer, CI, dependency, ADR/PRD/policy/work-package, or `.brief/` change |
| Cache gap closed | The old helper deleted five tables and missed `cached_catalog` and `outlet_settings`; `switchOutlet` also flipped the label before purging. One helper now owns the exact outlet-scoped set: `OUTLET_SCOPED_CACHE_TABLES` = `cached_catalog`, `cached_customers`, `cached_vehicles`, `cached_vehicle_history`, `cached_orders`, `outlet_settings`, `cache_state`. `clearOutletScopedCaches` replaces `clearPersonalCaches`; `outbox` and `local_orders` are never touched. `PERSONAL_DATA_TABLES` (destructive sign-out) now also includes `cached_catalog`, so sign-out cannot leave a previous outlet's catalog on disk |
| Switch sequence | `AuthProvider.switchOutlet` now: validates the target against the stored active outlets → checks pending sales for the outlet being left only while that outlet is still available (an unavailable outlet's preserved queue cannot trap recovery) → calls the server → rejects a null server pin before any local mutation → bumps the cache generation → purges all seven read caches and receipt exports **before** the label flips → saves the session → sets state. A post-pin save/purge failure revokes the token best-effort, clears the credential (fail closed), keeps the queue, and tells the user to sign in again. Sign-in always purges the read cache after a generation bump |
| Unavailable outlet | `activeOutletId` in the auth context is derived: `null` when the pinned id is absent from the server's active/assigned outlet list. `outletUnavailable` drives an explicit state; Jual/Stok/Pesanan/Pelanggan/Kendaraan render the notice plus a `Pilih outlet di Lainnya` link only (no search, lists, empty states, or refresh controls); no scoped read or upload runs. The switcher renders first in Lainnya for recovery. Single-outlet users keep no switcher; a user with several assigned outlets and one remaining after deactivation sees the recovery choice. A user with **zero** active assigned outlets is rejected as unauthenticated by the server (`scope.outlets.length === 0` before the session payload), so that boundary never reaches this screen and is not a P5 state. Login keeps first-active-outlet bootstrap (no picker, no remembered outlet) |
| States & accessibility | Switcher reuses the payment radio pattern (56 dp rows, selected 2 px accent border + `accent.subtle`, fixed 24 dp check slot, text `✓`), `radiogroup`/`radio` with `checked`, full name wrapping, `busy` while switching, rows disabled offline with a visible caption and accessible hint, pending caption + `Buka antrean`, no-op tap ignored. Offline refusal leaves the selection unchanged; pending block names the exact count and queue path; failure copy says `Outlet tidak berubah` and offers retry; the server-null/failed-save path fails closed. Alerts are the single announcement channel (no duplicate live-region call). Jual/Pesanan/Stok/Lainnya chips and the Jual offline banner use `preservedPending` so the header never claims an idle queue; the auto-send sentence is suppressed while the outlet is unavailable |
| Cache-race hardening | `src/cache/refresh.ts` re-checks the session generation immediately before `saveOutletSettings` and around `refreshHistory`; a switch during `orderDetail`/`vehicleHistory` cannot write a previous outlet's settings/history after the purge |
| Real device | Infinix X6882 (Hot 50), Android 14, arm64-v8a, `adb devices` state `device`; **no emulator/AVD**. Dev DB at loopback:55432, app over `adb reverse`; owner/cashier disposable credentials provisioned for the run and never recorded |
| Before switch (on disk) | Active `Outlet Pusat`: `cached_catalog 11`, `cached_customers 6`, `cached_vehicles 4`, `cached_vehicle_history 0`, `cached_orders 15`, `outlet_settings 1`, `cache_state 4` (all `b0000000-…-0002`); `local_orders 1` (`APPLIED`), `outbox 1` |
| After switch (on disk) | Long-name outlet active: every data table `0` rows, `cache_state 4` rows only for the new outlet (`b4667874-…`), **zero** rows whose `outlet_id` is the previous outlet; `local_orders 1` + `outbox 1` (`APPLIED`) preserved. Jual shows the new outlet name and `Belum ada data` (no previous-outlet product), cart empty |
| Unavailable with preserved queue (on disk) | Pinned outlet deactivated → relaunch: Jual header `Outlet tidak tersedia`, explicit notice, no cart/checkout; Lainnya shows `1 menunggu`, the switcher first, and `1 transaksi tersimpan untuk outlet yang tidak aktif`; Sinkron shows `Antrean outlet tidak aktif`, preserved count, disabled sync with a reason, recovery link, and no `Antrean kosong`. Disk at that moment: all seven read tables `0`; `local_orders 2` (one `APPLIED`, one `RETRY`) and `outbox 2` preserved. Recovery switch reloads the chosen outlet and keeps both rows |
| Pending / offline | The offline refusal was re-captured after the final repair round (rows disabled + caption + unchanged selection). The pending-block alert (`1 transaksi belum tersinkron`, `Buka antrean` → `/sinkron`) was captured in the earlier device round; the final handler differs only in alert copy/acknowledgement and is covered by `outlet-switcher-screen`, so it is not re-captured after the last repair. After syncing, the switch succeeds and the `APPLIED` local row survives |
| Focused tests | **PASS** — mobile `jest` **123 tests / 19 suites**. New P5 files: `outlet-cache-isolation` (12: 7-table purge with queue preserved; sign-out wipes catalog; success purge+queue; pending block; offline refusal; save/purge failure fail-closed; unavailable purge; null pin; sign-in purge; switcher radio/long-name/single/recovery), `outlet-switcher-screen` (8: success, offline-disabled, pending block + queue path, no-op, unavailable, single outlet, Sinkron preserved composition, vehicle-detail unavailable), `sale-outlet-reset` (2: A→B empties cart, unavailable checkout refused), `sync-unavailable` (2: preserved count visible with rows/upload hidden, explicit refresh target). `cache-refresh` adds 2 generation-abort tests (settings, history) |
| `typecheck` / `lint` (`@workshop-pos/mobile`) | **PASS** — `tsc --noEmit` 0 errors; `eslint .` 0 errors / 0 warnings |
| Review | `designer` design-quality gate: initial **CHANGES REQUIRED** (cart reset, false all-synced copy, false unavailable empty states/dead controls, radio-row pattern, `checked`, offline reason, long-name/disabled tokens); first repair round fixed those, the second pass found queue/vehicle-detail truthfulness gaps; after those fixes the focused final re-check returned **APPROVE** (switcher, 56 dp targets, honest preserved-queue framing, no false empty/auto-send states; Kendaraan first-open loading code-verified). Read-only `reviewer`: CHANGES REQUIRED initially (false pending zero, post-pin save divergence, retry feedback, unreachable purge message, missing coverage); repaired; **APPROVE**, no new blockers. Read-only `security-reviewer`: CHANGES REQUIRED initially (cache-generation late writes, unavailable queue/receipt exposure, null-pin fallback, conditional sign-in purge); repaired; **APPROVE**, no new blockers; residuals recorded as hardening only (deep-link receipt/detail guards pre-existing, raw-pin pickers unreachable while unavailable) |
| Aggregate gate | `env -u CI bash scripts/check.sh` on the frozen candidate: **PASS** — exit 0, 268.85 s, final line `All gates passed.` License report, typecheck, lint, unit, integration, Playwright E2E, and Next build ran in order. The run was piped through `tail`, so non-mobile per-suite counts were not captured; the direct mobile run is **123 tests / 19 suites**. `scripts/ci-local.sh` was not run because no CI path changed |
| Post-gate doc edits | After the frozen gate, only §7.34 wording (the aggregate-gate row, a blank line, and evidence-recency qualifiers) was written; no code, test, config, or dependency changed |
| Not started | P6 manual stock transfer and P7 report/export work remain **not started**. No transfer, ledger-type, report-format, CSV, realtime, or server-side change was made |
| NOT VERIFIED | iOS and tablets; TalkBack announcement quality/screen-reader session; light theme and dynamic-type/large-font layouts; physical 58/80 mm printer; post-repair capture of the pending-block alert (Jest-covered); production/staging deployment. Device captures are dark theme at 1080×2460 (360 dp). The Sinkron preserved-queue capture used 1 preserved row (the Jest composition test uses 3) |

### 7.35 P6 manual inter-outlet stock transfer (2026-11-30, branch `feat/p6-stock-transfer`)

| Area | Evidence |
|---|---|
| Schema and enums | `ledger_entry_type` gains `TRANSFER_OUT`/`TRANSFER_IN`; `ledger_source_type` gains `TRANSFER`. New `stock_transfers` table: business, code, source/destination outlet and product, positive quantity, mandatory reason (3–200), optional reference (≤100), idempotency key (8–128), SHA-256 request hash, actor, timestamp. Checks reject equal outlets, bad reason/hash/key shapes; unique keys are `(business, source_outlet, actor, idempotency_key)` and `(business, code)`; indexes cover business, both outlets, both products, and the key probe. `stock_ledger` adds transfer shape checks: `TRANSFER_*` requires `source_type='TRANSFER'`, non-null source id, no order line, no override, and the correct direction; `source_type='TRANSFER'` is only legal on a transfer leg. |
| Migration safety | `0005_p6_transfer_enums` adds labels only (idempotent `ADD VALUE IF NOT EXISTS`). `0006_p6_stock_transfers` creates the table, indexes, FKs, ledger checks, `SELECT`/`INSERT` grant to `app_rw`, a reference trigger (same business; product belongs to its outlet; destination outlet/product active; source product not deleted), and an append-only trigger. All new enum labels are compared as `::text` so the fresh migration is legal inside the drizzle migrator's single pending-migration transaction. Fresh scratch database: **7 migrations, 24 tables, 11 triggers**, all three new labels present (`TRANSFER_OUT`, `TRANSFER_IN`, `TRANSFER`). `drizzle-kit generate` reports **no schema changes**. No existing ledger row or order was rewritten; no backfill. |
| Transfer service | `apps/web/app/api/v1/inventory/transfers/_lib/transfer-service.ts`: role check (`manage_stock` = Owner/Admin), destination outlet active and in scope, Owner-only deactivated source transfer-out (D-16; Admin denied and audited), destination product must already exist/active in the destination outlet (no auto-create), both product rows locked `FOR UPDATE` in id order, source balance re-derived from the ledger, source non-negative, one `TRANSFER_OUT` (`before → before − qty`) and one `TRANSFER_IN` (`before → before + qty`) sharing `source_id`/`source_ref`, one transfer document, one audit row, one transaction. No order, line, payment, refund, tax, discount, or revenue row is written. |
| API and contracts | `POST/GET /api/v1/inventory/transfers`, `GET /api/v1/inventory/transfers/[id]`; Zod create/response/list/query/options contracts; ledger entries now carry `sourceId` so the movement history links `TRANSFER_*` rows to the transfer document. Replay with the same actor/source/key/content returns the original with `replayed: true` and writes no second pair (HTTP 200); changed content is 409; a key used by another actor/outlet is 409 without returning the original. |
| Web UI | `/inventory/transfers` (form + recent list), `/inventory/transfers/[id]` (document detail), `TransferForm`/`TransferResultCard`/`TransferTable`, inventory header link, ledger `Transfer keluar`/`Transfer masuk` labels and document link. Both outlets are always explicit; no combined stock total. States covered: loading form/table skeletons, empty (fewer than two active outlets / no products / no destination product), permission denied, source insufficient (danger preview, no negative projection), missing/inactive destination, validation summary with focused `role="alert"` and field links, offline banner + disabled reason, failed/500/network with values retained, idempotent replay copy, success live region, long names and 320/1440 layouts. |
| Focused checks | `npm run typecheck` **PASS** (0 errors). `npm run lint` **PASS** (0 errors, 0 warnings). `npm run test:unit` **PASS** — mobile 123, web 131, auth 208, contracts 79, core 55, db 11, design 4 (**611 tests**; 19 mobile suites + 33 Vitest files). `packages/db` integration **PASS** — **78 tests** (6 transfer DB constraint tests). `apps/web` integration **PASS** — **199 tests** (12 transfer service tests: happy path 10→7/+3, scoped replay, changed-content conflict, cross-actor key, Cashier/Mechanic denial + audit, cross-outlet denial, insufficient, missing/inactive destination, inactive destination/owner-only inactive source, ledger links, concurrent transfers, forced second-insert rollback, concurrent sale-vs-transfer). |
| Playwright and axe | Transfer Playwright **5/5**: Owner post + both consequences + shared ledger link + detail; destination-product empty/source-insufficient; Cashier/Mechanic page 403 + API 403; 500/network/offline with values retained and no ledger change; Owner D-16 inactive source→one active outlet. Back-office axe **2/2** (login + every route including `/inventory/transfers`), zero violations; transfer page and detail were also analyzed with zero violations. 320 px and 1440 px `scrollWidth <= innerWidth` assertions pass. |
| Review | `designer` design-quality gate: initial **CHANGES REQUIRED** (error summary/focus, impossible negative preview, stale errors, undefined ledger link class, technical IDs/jargon, unexplained disabled selects, missing offline state, Admin dead-end, table-shaped form skeleton); all nine repaired; focused re-check **APPROVE**. `reviewer`: initial **CHANGES REQUIRED** (D-16 UI gate, missing post-first-insert rollback test, missing sale-vs-transfer race); repaired with a one-active-outlet D-16 Playwright precondition, a forced `TRANSFER_IN` failure test, and a sale/transfer race test; focused re-check **APPROVE**. `security-reviewer`: **APPROVE** — RBAC, cross-outlet, idempotency leakage, SQL/trigger safety, append-only grants, and PII/secrets reviewed; one non-blocking note (inactive destination status now checked after the non-Owner scope denial). `completion-auditor`: **COMPLETE** before the gate. |
| Scope / untouched | No change to `apps/mobile/**`, P7 report/export calculation or CSV format, auth/session, customer/vehicle/order scoping, dependencies, CI, hooks, Compose, or ADR/PRD/decision-policy/work-packages. Stock valuation includes both legs; after a transfer the integration test asserts `orders`/`payments`/`refunds` row counts are unchanged and the daily-sales `netSales` figure stays zero. Payment-mix, tax, and end-of-day figures are not separately queried by the P6 test. |
| Aggregate gate | `bash scripts/check.sh` on the frozen candidate: **PASS** — exit 0, 271.17 s, final line `All gates passed.` License report 1,773 locked packages (659 runtime, 922 dev, 192 optional); typecheck and lint clean; unit **611** (mobile 123, web 131, auth 208, contracts 79, core 55, db 11, design 4); integration **327** (web 199, auth 50, db 78); Web E2E **80 passed** in Chromium; Next.js production build compiled. `scripts/ci-local.sh` was not run because no CI path changed. The first full-suite attempt failed only at the transfer denial test because `auth.spec` deliberately locks the seed Mechanic for 15 minutes (HTTP 429); the test now creates fresh Cashier/Mechanic staff, and the rerun above passed. |
| Post-gate edits | After the gate, only this §7.35 aggregate-gate row, the two §7.35 honesty corrections (three new enum labels; the exact revenue assertions), the §5 decision-log P5/P6 status, and the §9.3 status were written; no code, test, config, dependency, or migration changed. `apps/web/next-env.d.ts` was restored to the committed `.next/types` imports after the dev-server run and is clean. `packages/db/README.md` still lists the pre-P6 grant groups and migration inventory; it was not edited because the brief limits P6 documentation to `docs/STATUS.md`, so this remains a WP2/db-owner follow-up. |
| NOT VERIFIED | Mobile/offline transfer is out of scope and not implemented. No real-device, screen-reader, 768–1024 px, dark-theme, or screenshot capture was performed in this session; rendered evidence is Chromium Playwright + axe at 320/1440. P7 remains not started. |



### 7.36 P7 per-outlet reports and exports (2026-11-30, branch `feat-p7-outlet-reports`)

| Area | Evidence |
|---|---|
| Task class | `sensitive` outlet authorization, report figures, personal-data exports, cross-outlet leakage. Brief `.brief/p7-multi-outlet-reports-exports.md` (untracked). Owned report page/components, export read-model/routes, focused tests, and this section only. No mobile, schema/migration/seed/contracts, auth/session, API scoping, P5/P6 service/form, report formula/type, dependency, CI, ADR/PRD/policy/work-package, or `.brief/` change |
| One active outlet | Page `h1` is `Laporan <outlet>`; the description line immediately below reads `Outlet aktif: <name>.`; the filter prints `Outlet aktif` + the name as text (no outlet selector, no `Semua outlet`/aggregate copy); the page resolves only `session.session.activeOutletId` and ignores `?outletId=` (E2E asserts a foreign query parameter still renders the active outlet). Panel `aria-labelledby` combines the panel title and the outlet, including all four end-of-day panels. A null/deactivated active outlet keeps the existing explicit unavailable state with no report data |
| CSV identity | `outletFileSlug` folds NFKD to `[a-z0-9-]`, uses a 31-character name slug plus the 8-character outlet id (so similar names cannot collide), and falls back to `outlet-<id8>`. Filenames are `<report-label>-<outlet-slug>-<dates>.csv` (single date for end-of-day/stock-valuation; `from_to` for ranges) and `buku-besar-stok-<outlet-slug>-<dates>.csv`, e.g. `laporan-penjualan-harian-outlet-pusat-b8000000-2026-11-27.csv`. Every report CSV keeps an `Outlet` column with the outlet name; `Content-Disposition: attachment`, `x-content-type-options: nosniff`. No customer PII, path separator, control character, or formula-leading text in a filename |
| Scope, auth, audit | `buildReportCsv`/`buildLedgerCsv` resolve the active outlet and refuse a foreign `outletId` before the period check, so a cross-outlet attempt is audited even with an invalid range. Owner/Admin export (`export_csv`); Cashier reads but gets no export control; Mechanic is denied the page and the API. `report.exported`/`ledger.exported` record outlet id, period, and the actual CSV data-row count only; no PII. Integration counts exactly one new export audit row per call and +2 denial rows for report+ledger, all carrying the requested-in-scope outlet id and no foreign name |
| Range and states | The page and the export share the 366-day `reportRangeQuerySchema` cap; an invalid range renders the error panel (no figures, no export control, retry defaults to today); empty period/true zero stay explicit and distinct; the client export button announces `Menyiapkan CSV…`, then `CSV <report> untuk <outlet> diunduh: <filename>`, or a `role=alert` failure naming report+outlet with the action re-enabled; state resets on report/period change via key + AbortController |
| Transfers vs revenue | Integration creates a P6 transfer: stock valuation A `P2` 5→3, B `P4` 6→8 (A total −100,000); ledger CSV A contains `Transfer keluar`, B `Transfer masuk`; daily sales, payment mix, tax, expected cash, and end-of-day figures stay unchanged at zero; `orders`/`payments`/`refunds` row counts unchanged. No report formula changed |
| Presentation and a11y | Single-date reports render exactly one usable date field (label above input); range fields use full-width/260 px columns, and every `input[type=date]` has `scrollWidth === clientWidth` at 320/768/1024/1440. A 60-character single-token outlet name causes no page overflow at 320 before or after export; panel meta, description, and success status wrap anywhere (`min-w-0` + `overflow-wrap:anywhere`). Loading skeleton has no inner filter bar (`withFilterBar={false}`). 44 px targets and token focus rings retained |
| Focused checks | `npm run test:unit --workspace @workshop-pos/web` **PASS** 137/137 in 14 files; report DOM 15/15; full web integration **PASS** 206/206 in 9 files (reports file 29/29, P7 block 8); focused Playwright **25 passed** (`reports-audit-settings` 13 + `zz-active-outlet` 10 + `a11y` 2) with axe zero violations on `/reports`, payment-mix, and end-of-day; `typecheck` and `lint` for `@workshop-pos/web` clean |
| Review | `designer` design-quality gate: **APPROVE** after two repair rounds (export state reset+filename announcement, single-date field/clipping, loading skeleton geometry, outlet description line, long-token wrapping). Read-only `reviewer`: **APPROVE** after the range/export-cap blocker was fixed (page hides export, export builder enforces the same cap; slug always carries the outlet id). Read-only `security-reviewer`: **APPROVE** after scope-before-range ordering, audit row-count alignment, and `nosniff` were added; cross-outlet HTTP routes and PII-free filenames verified. `qa-engineer`: **PASS** after the HTTP cross-outlet, export pending/success/failure, and exact audit delta assertions were added. Read-only `completion-auditor`: **complete** — brief coverage, owned-path discipline, evidence honesty, and exclusion of mobile/schema/auth/CI changes verified |
| Aggregate gate | `fnm exec --using=26.13.1 -- bash scripts/check.sh` on the frozen candidate after the completion audit: **PASS** — exit 0, 240.75 s, final line `All gates passed.` License → typecheck → lint → unit → integration → Playwright E2E → Next.js production build. The first gate attempt failed only at E2E test-data ordering (an earlier suite left the owner active on a differently named outlet, and an end-of-day empty-state fixture shared today's date); the suite now pins the seed active outlet before each report test and uses a fixed empty date. A later review found stock-valuation navigation could inherit `from > to`; the page now canonicalizes `from = to` for that report and a focused E2E covers the switch before the final gate rerun. `scripts/ci-local.sh` was not run because no CI path changed |
| Scope / untouched | No change to `apps/mobile/**`, P5/P6 transfer service or form, schema/migrations/seed/contracts, auth/session, API scoping, report formulas/types, dependencies, CI, hooks, Compose, ADR/PRD/decision-policy/work-packages, or `.brief/`. The only shared-file touches are report tests that restore the seed outlet tax and the full-ZZ order assumptions |
| NOT VERIFIED | Mobile reports/exports (out of scope), Firefox/WebKit, a manual screen-reader and keyboard session, 320 px axe, dark-theme screenshots, production/staging. Real-device work remains WP9/M3 |


### 7.37 Hardware pilot — 58 mm ESC/POS and TalkBack (2026-11-30, worktree `test-printer-talkback-pilot`)

| Check | Observed |
|---|---|
| Task class | `sensitive` verification-only (real Bluetooth hardware, receipt money, accessibility). Brief `.brief/printer-talkback-hardware-pilot.md`. Only `docs/ops/handover-evidence.md` §WP9B, this section, and `docs/ui/a11y-audit.md` changed; no application/test/schema/contract/CI/dependency/Compose change |
| Candidate | `a2f33a3`; debug APK rebuilt from the working tree (BUILD SUCCESSFUL 1 m 57 s) and installed; app 0.1.0 (versionCode 1). Infinix X6882, Android 14/SDK 34, `adb devices` state `device`, no emulator. API local on `127.0.0.1:3000` via `adb reverse`, disposable `workshop_pos_pilot` database, synthetic data only |
| Printer | `RPP02N`, model **EP5859 V2**, firmware **6007**, ESC/POS, **PC437**, 58 mm; bonded through Android Settings after a power-cycle (`bond_state:2`). No 80 mm printer exists, so that leg is `NOT VERIFIED/BLOCKED` |
| Print results | Four 58 mm prints app-reported success: product copy **2.41 s**, offline/local **2.44 s**, synced **2.42 s**, cash-change **5.16 s** (tap → success notice, n=4). The ≤ 5 s p95 target is **not claimed** (one run exceeded 5 s). Paper photograph confirms header, invoice, Asia/Jakarta date/time (paper has no `WIB` token), cashier, item, qty × price, subtotal, PPN 11%, total, cash, cut, and `SALINAN`; offline preview carries `SALINAN LOKAL — BELUM TERSINKRON`; synced receipt carries `INV/2026/000002`; change receipt prints `Kembali Rp 22.500` |
| Picker states | Printer row, permission-denied, adapter-off, and print-failure states observed with state exclusivity; permission/adapter copy is Bahasa, but the failure detail is the raw Java transport string (H5). Empty state not reachable because a bonded non-printer wearable is listed; the picker does not filter to printers (H4) |
| Defects found (not fixed) | **H1** 58 mm template is 35 columns but the tested printer prints 32 → totals/rules wrap (photo). **H2** accented characters print as `?` (`É`→`E?`). **H3** offline jasa sale without a vehicle is accepted locally, then permanently rejected by `/api/v1/sync` (`Baris jasa memerlukan kendaraan.`) with only `Data yang dikirim tidak valid.` in the queue. **H4** picker offers a bonded non-printer wearable as `Cetak ke <name>` and fails after 15.1 s. **H5** failure copy is raw Java transport text (English); after selection the receipt shows `Mencetak…` for 15.1 s with both fallback actions disabled, then an inline notice instead of the designed failure sheet. **H6 (inference, not device-verified)** a server-voided order may reprint from mobile as an unvoided paid receipt because `voided` comes only from local outbox state. **H7** the cash receipt prints applied `Tunai` + `Kembali` but not the tendered amount |
| Fallbacks | Offline (airplane mode, `Active default network: none`): `Simpan PDF` produced a `.pdf` and `Bagikan struk` produced `struk-INV-2026-000001.txt` through the share sheet |
| TalkBack | Enabled on the device, TTS default set because TalkBack reported `TTS is not ready`; the founder then directed stop, so **no flow was walked** and labels/roles/focus/announcements/48 dp are `NOT VERIFIED`. Device restored (TalkBack off, TTS default `null`, font scale 0.85) |
| Scope / untouched | No code, test, schema, migration, seed, contract, CI, hook, dependency, Compose, ADR/PRD/policy/work-package, or `.brief/` change; no production/staging access; no customer PII or credential in the committed docs (disposable local credential/PIN/session files were deleted; the self-test PIN is not reproduced) |
| Follow-up | A separate sensitive fix task is required for H1–H7 (58 mm = 32 columns + preview parity in `DESIGN.md` lines 333/753/927/1063 and `docs/ui/state-matrix.md` line 134, accent-stripping transliteration, client-side jasa-without-vehicle validation, printer filtering, designed failure copy/cancel, server-void reprint check, cash-tendered readout); 80 mm and TalkBack need buyer hardware/approval |
| NOT VERIFIED | 80 mm printing, `DIBATALKAN` reprint, TalkBack flows/48 dp, true empty picker, on-device searching/printing indicator, share/PDF immediately after a failure, physical legibility of prints #2–#4 (only the first was photographed), printed offline stamp, font scaling beyond the 0.85 capture value, iOS/tablet |

### 7.38 Printer/receipt fixes H1–H7 — 58 mm real hardware (2026-11-30, worktree `fix-printer-h1-h7-58mm`)

| Check | Observed |
|---|---|
| Task class | `sensitive` (receipt money readout, offline sale validation, native Bluetooth filtering/timeout, receipt status, real 58 mm hardware). Brief `.brief/fix-h1-h7-printer-receipt.md`; code paths `packages/core/src/receipt.ts`, `apps/mobile/src/printing/**`, `apps/mobile/app/jual/**`, `apps/mobile/src/domain/commit-sale.ts`, `apps/mobile/modules/escpos-bluetooth/**`, focused tests, `docs/ui/DESIGN.md`, `docs/ui/state-matrix.md`, this section, §WP9C |
| Candidate | Branch `fix/printer-h1-h7-58mm`; debug APK built with `npx expo run:android --device` (Gradle `BUILD SUCCESSFUL in 2m 47s`) and installed over app 0.1.0. Infinix X6882, Android 14/SDK 34, `adb devices` state `device`, no emulator. Local Next.js API on `127.0.0.1:3000` via `adb reverse`, disposable `workshop_pos_pilot` database, synthetic data only |
| Printer | `RPP02N`, model **EP5859 V2**, 58 mm, ESC/POS, bonded in Android Settings (`cod:0x800604`); no 80 mm printer exists, so that leg remains `NOT VERIFIED/BLOCKED` |
| H1 32 columns | Preview reads `58 mm · 32 kolom`; paper rules are 32 dashes, `TOTAL` sits below a rule and prints emphasised, every amount is right-aligned on its own row (`Rp 75.000`, `Rp 250.000`, `Rp 277.500`), and the thank-you footer wraps to two centred lines without clipping. No amount wrapped on paper. Vehicle label (`B1234XYZ Honda Beat 110`) wraps its model to a second line at 32 columns; that is text wrapping, not an amount. The 32-character offline stamp is unit-tested to fit exactly; an offline-stamp paper leg was **NOT VERIFIED** (see below) |
| H2 accents | Synthetic `Jasa Servis Café Élite` printed as `Jasa Servis Cafe Elite` — no `?` byte. Unit tests cover `É`/`é`, `—`, `–`, `×`, `Ø`, `ß`, `Æ` folding |
| H3 offline jasa without vehicle | With the server stopped, a service-only cart without a vehicle showed `Kendaraan belum dipilih` + `Baris jasa memerlukan kendaraan…`, the Bayar control reported `enabled=false`, and the device outbox still held only the two earlier `APPLIED` rows (no unsyncable row). A service sale with a vehicle and a product-only sale both still commit. Existing queued rows are never deleted |
| H4 picker | Picker listed only `RPP02N` (imaging class) after `BLUETOOTH_CONNECT` was granted; the bonded wearable was absent in this run because it is no longer paired. Unit tests exclude a 0x07xx wearable and a 0x0000 device, and the empty state says only printer-class devices are shown. No personal device name/MAC is recorded here |
| H5 failure/cancel/fallback | Printer powered off: after the bounded 10 s timeout the designed sheet showed `Struk belum tercetak` / `Printer tidak terhubung.` with `Coba lagi`, `Simpan PDF`, `Bagikan struk`, `Tutup`, all enabled; no raw Java transport text. `Simpan PDF` opened the Android share sheet immediately after the failure. `Batalkan pencetakan` was visible during the pending state and its tap produced `Pencetakan dibatalkan. Gunakan Simpan PDF atau Bagikan struk bila perlu.` with fallbacks still enabled. A later print with the printer powered on succeeded. Wall-clock latency was not persisted this run |
| H6 void reprint | Back-office void through `POST /api/v1/orders/:id/void` (Owner re-auth) confirmed `status: VOID`, `receiptAvailable: true`. The next mobile reprint printed `STRUK` / `*** DIBATALKAN ***` / `SALINAN` on 58 mm paper, with all figures unchanged. With the server stopped, a synced receipt was refused with `Status transaksi belum dapat diverifikasi. Sambungkan ke internet lalu coba lagi; salinan tidak dicetak.` and produced no paper (fail closed) |
| H7 cash readout | The same paper printed `Tunai diterima Rp 100.000` and `Kembali Rp 16.750` against `TOTAL Rp 83.250`; stored `payments.amount` remains the applied 83.250 and `changeAmount` 16.750. Core and mobile tests assert the tendered figure is derived for display only |
| Focused checks | Core `57/57` in 6 files; mobile `141/141` in 21 files; web unit `137/137` in 14 files; `orders.integration` `36/36` in 1 file; repo typecheck and lint green before the frozen gate |
| Aggregate gate | **PASS** — `env -u NODE_ENV … E2E_BASE_URL=http://127.0.0.1:3101 fnm exec --using=26.13.1 -- bash scripts/check.sh`: exit 0, 278.35 s, final line `All gates passed.` License → typecheck → lint → unit (mobile 141, web 137, auth 208, contracts 79, core 57, db 11, design-tokens 4) → integration (web 207, auth 50, db 78) → Playwright Chromium **88 passed** → production build. Two prior attempts stopped before E2E assertions: port 3100 was held by an unrelated omp-supervised `c1-web-3100` service (not killed); after moving the gate to free port 3101 the build attempt still failed at `/_global-error` because this shell exported `NODE_ENV=development` (the documented §7.18 condition), so the final run unset that variable. No gate/config change; `scripts/ci-local.sh` not run (no CI-path change) |
| Scope / untouched | No schema/migration/contract/auth/outlet-scoping/reports/transfers/CI/dependency/ADR/PRD/decision-policy/work-package or brief/session scratch files. No push/deploy/production access. Synthetic data only; no credential, PIN, MAC, or local path recorded |
| NOT VERIFIED | **TalkBack excluded by explicit founder decision** (no session run, no accessibility sign-off). **80 mm printing/preview excluded** (no hardware and no claim). Physical offline-stamp paper leg, physical wearable filtering (device no longer paired; unit-tested), iOS/tablet, and persisted print latency are not verified |



### 7.39 Meja v6 implementation — spike, mobile five-tab shell, sale/cart/payment/receipt, web records (2026-12-01, worktree `feat-meja-v6`)

**Scope:** production implementation of the approved Meja v6 direction on the real app. No API route, contract, schema, migration, seed, auth, outlet-scoping, money/stock/payment domain, P6 transfer, or P7 report/export formula was changed. `docs/ui/prototype/**` was not imported.

**ADR-0003 spike (throwaway NativeWind branch):** Expo 58.1.0 / RN 0.88.1 / React 19.3.1. `nativewind@4.2.7` + `tailwindcss@3.4.17` installed; `tsc --noEmit` passed; `npx expo export --platform android` passed; `./gradlew :app:assembleDebug` passed in 9m32s (403 tasks; APK 267,809,493 bytes). Hermes bundle 7,858,661 bytes vs 6,620,492 without NativeWind (+1,238,169 bytes, +18.7%); 44 packages including Reanimated/Worklets/Gesture Handler. Cold start and device dialog behavior were not measured (no device), so the full spike gate did not pass. **Option B adopted:** copy-owned token primitives + `@rn-primitives/dialog`/`portal`; NativeWind and its Tailwind pipeline are absent. Reanimated/Worklets/Gesture Handler remain transitive of expo-router itself, as before the spike. Evidence: `docs/adr/0003-mobile-component-framework.md` §12 and `docs/ops/license-inventory.md` §9.

**Implemented**
- Tokens: `surface.frame/canvas/sheet/paper`, `text.onFrame/mutedOnFrame/paperInk`, `accent.teal`, v6 type roles, `tabBarFive=72`, `saleAction=56`, `productTile=118`, `cartBar=68`, `cartPane=340`, `cartSheetMax=82%`, `rail=84`, `sidebar=248`; generated CSS/TS and contrast tests.
- Mobile primitives: `Screen`, `FrameHeader`, `TabBar`/rail, `Sheet` (dialog primitive), `Money`, `Plate`, `StatusPill`, `SummaryStrip`, `ProductTile`, `CartBar`, `ActionBar`, `NumericKeypad`, `EmptyState`, `ErrorState`, `Skeleton`, `ActionRow`, `MenuTile` under `apps/mobile/src/ui/**`.
- Mobile shell/screens: five tabs with center Jual (Mechanic has four), Beranda summary/actions/role-filtered menu grid, Jual product grid + phone cart bar/sheet + 340 dp tablet cart, full Keranjang ticket, payment job strip/dark hero/3-up method/keypad/action bar, receipt dark summary band + paper-white 32-column preview, Stok/Lainnya/Pesanan moved to the frame header.
- Web: 248 px deep-petrol sidebar, outlet chip in the top bar <1024, orders operational strip (1/2×2/4-up), dark header only on the orders table, stacked records <768, detail/form two columns at ≥1200, explicit 1/2/4 summary contract.
- Tests: `apps/mobile/tests/meja-ui.test.tsx` (primitives, disabled tile, cart sheet), `apps/web/tests/orders-ops-strip.test.tsx` (12-digit money, em-dash failure), e2e orders responsive assertions at 320/390/768/1024/1440.

**Verification observed**
| Command | Result |
|---|---|
| `npm run test:unit --workspace @workshop-pos/design-tokens` | 6/6 passed |
| `npm run test:unit --workspace @workshop-pos/mobile` | 146/146 passed, 22 suites |
| `npm run test:unit --workspace @workshop-pos/web` | 139/139 passed, 15 files |
| `npm run test:integration --workspace @workshop-pos/auth` | 50/50 passed (first concurrent run timed out one throttle test; focused rerun green) |
| `npm run test:integration --workspace @workshop-pos/db` | 78/78 passed |
| `npm run test:integration --workspace @workshop-pos/web` | 207/207 passed, 9 files |
| `npx playwright test tests/e2e/orders-payments.spec.ts` | 11/11 passed, including 320/390/768/1024/1440 orders overflow and summary-column assertions |
| `npx playwright test tests/e2e/a11y.spec.ts` | 2/2 passed |
| `npx playwright test tests/e2e/auth.spec.ts tests/e2e/users.spec.ts` | 17/17 passed |
| `npx playwright test tests/e2e/customers-vehicles.spec.ts` | 5/5 passed |
| `npm run typecheck --workspace @workshop-pos/mobile` / `@workshop-pos/web` / `@workshop-pos/design-tokens` | green |
| `npm run lint --workspace @workshop-pos/mobile` / `@workshop-pos/web` | green |
| `npm run build` | green |
| `npx expo export --platform android` | 6,629,664-byte Hermes bundle |
| `./gradlew :app:assembleDebug` | BUILD SUCCESSFUL, 16m38s, 403 tasks |
| `npm run license:report` | `PASS: no disallowed runtime licenses` |

The first full Playwright run (83 passed, 5 failed) overlapped the integration suites; the five failures were auth/users/a11y/customers tests and each passed when rerun in isolation. The focused orders spec passes 11/11 after the final responsive assertions.

**Gate verdicts:** **designer PASS** after two repair rounds (dark-header cascade, frame focus contrast, 12-digit payment/product fit, 48 px targets, fake-zero stock, state parity on Stok/Pesanan/Lainnya/receipt, rail semantics/width, documented rail scope). **reviewer PASS** with non-blocking notes (Beranda cache is a 50-order approximation, documented in UI copy; sheet safe-area fixed). **security-reviewer PASS** with no new security blocker; zustand added to the license/notice record and Owner-only menu filtering tightened. Completion-auditor and the frozen aggregate gate are recorded in §7.40.

**Contrast evidence (computed from new tokens):** on-frame 11.56:1 light / 14.13:1 dark; muted-on-frame 6.63:1 / 8.10:1; teal on sheet 5.47:1 / 8.92:1; teal on canvas 4.72:1 / 9.92:1; ink on canvas 15.30:1 / 15.59:1. All text pairs ≥4.5:1.

**Scoped deviations:** the tablet rail carries the five routes plus the existing Pelanggan, Kendaraan, and Sinkron destinations. Legacy primitives in `src/components/forms|chrome|ui` still back non-Meja screens (masuk, kunci, konflik, kendaraan, pickers); the Meja tabs and receipt use `src/ui`. Laporan/Log audit/Pengguna/Outlet/Pengaturan stay web-only until a mobile screen exists; no dead link is rendered. Beranda's menu grid is hidden at ≥600 dp.

**NOT VERIFIED**
- **Real Android device:** `adb devices` returned an empty list; no emulator was used. Launch/login/five tabs/sale/offline/payment/receipt were not run on hardware.
- **TalkBack:** NOT VERIFIED by founder decision.
- **80 mm printing/preview:** NOT VERIFIED by founder decision; the 32-column 58 mm preview path is unchanged and its unit tests stay green.
- **Cold start and real-device dialog back/focus:** not measured. The Android debug build and bundle are green; runtime device behavior remains unverified.

### 7.40 Meja v6 frozen aggregate gate and completion audit (2026-12-01)

**Command:** `bash scripts/check.sh` on the frozen candidate. **Result:** `All gates passed.` (294.18 s; exit 0; re-run after the advisory follow-up fixes).

| Step | Observed |
|---|---|
| License report | `PASS: no disallowed runtime licenses.` |
| Typecheck | All workspaces green |
| Lint | All workspaces green (0 errors, 0 warnings) |
| Unit tests | mobile 146/146 (22 suites); web 139/139 (15 files); auth 208/208 (4 files); contracts 79/79 (6 files); core 57/57 (6 files); db 11/11 (2 files); design-tokens 6/6 (1 file) — **646 tests** |
| Integration tests | web 207/207 (9 files); auth 50/50 (1 file); db 78/78 (8 files) — **335 tests** |
| Web E2E | **90/90 passed** (1 worker, 3.3 m), including orders 320/390/768/1024/1440, Beranda/Laporan 320–1440, axe WCAG 2.2 AA, auth/users/customers/inventory/reports |
| Production build | Next.js build green; all routes emitted |

**Completion-auditor verdict:** `complete` — no blocking omissions. The auditor independently re-computed the v6 contrast pairs, cross-checked the STATUS counts, confirmed the ADR-0003 spike/Option-B record, verified zero diffs in API/schema/auth/seed/P6/P7 services, confirmed no prototype import, Lucide-only icons, no raw hex outside tokens, gitleaks on the changed set with 0 leaks, and full license/notice coverage. Non-blocking note: `next-env.d.ts` is a generated dev-server artifact and was normalized to HEAD before freeze.

**Frozen candidate status:** all requested implementation, design, code, security, and completion gates are green. Real-device, TalkBack, 80 mm, and cold start remain **NOT VERIFIED** and are not claimed as PASS. No push, deploy, production action, or brief deletion was performed.

### 7.41 P0 Meja v6 web parity — remaining back-office modules (2026-12-01, branch `feat/meja-v6-web-parity`)

**Scope delivered:** Beranda, login, Produk & Jasa, Pelanggan, Kendaraan (+ history), Stok (+ ledger, transfers/detail), Log audit, Pengguna, Outlet, and the audit/settings/users/outlets/inventory/orders permission-denied screens now share the Meja shell, tokens, page header, ruled table, and state language. Orders/reports keep their already-migrated composition; orders opts out of the shared stacked list because it owns a purpose-built mobile list.

| Area | Delivered | Evidence |
|---|---|---|
| Shared `DataTable` | Adds a below-768 stacked record list (identity, labelled fields, numeric alignment, row actions) beside the ruled table; `mobileLabel` for sortable headers, `mobilePrimary` for identity, `stacked={false}` opt-out. Table and list are separate DOM branches so table semantics survive. | DOM tests in `back-office-components.test.tsx`; width sweep below |
| Beranda | Page header with product wordmark + signed-in context, access facts (role/scope/active outlet), permission-filtered workbench tiles, explicit no-active-outlet warning. No invented metrics. | `web-parity.spec.ts` at 320/390/768/1024/1440; axe 0 |
| Login | 380 px Meja card, token fields, required labels, lockout/error/loading states preserved. | `auth.spec.ts`, `branding.spec.ts`, login width+axe pass |
| Pengguna | `DataTable` list, root-controlled Radix edit/deactivate dialogs, per-row unlock status, role/status chips, Outlet-only rename; owner protections and 403 page unchanged. | `users.spec.ts` (create/edit/deactivate/unlock/403); DOM/axe |
| Outlet | `DataTable` list, one root-controlled edit dialog, status chips, empty/error states, create form on Meja fields. Backdrop clicks do not discard edits, matching the prior native dialog; Escape still closes. | `outlets.spec.ts` (create/edit/switch/403/focus return); DOM/axe |
| Audit | Shared `DataTable`; action-led identity, before/after diff disclosure, explicit filtered-empty copy; read-only path unchanged. | `reports-audit-settings.dom.test.tsx`; axe |
| Permission denied | Dedicated `forbidden.tsx` for audit and settings (plus the existing users/outlets/inventory/orders boundaries): real 403 plus Meja `PageHeader` + `PermissionDenied` Bahasa copy, never Next's English fallback. | `reports-audit-settings.spec.ts` asserts 403 + Indonesian title for Cashier; users/outlets 403 specs unchanged |
| Catalog/customers/vehicles/inventory/transfers | Existing ruled tables now switch to stacked records below 768; long values wrap instead of clipping; PII masking, row actions, and dialogs unchanged. | width sweep + `customers-vehicles.dom.test.tsx` split-view action count |

**Commands and observed output (focused, after final edit except where noted):**

| Command | Observed |
|---|---|
| `npm run typecheck --workspace @workshop-pos/web` | green |
| `npm run lint --workspace @workshop-pos/web` | green |
| `npm run test:unit --workspace @workshop-pos/web` | **141/141 passed** (15 files) |
| `npm run test:integration --workspace @workshop-pos/web` | **207/207 passed** (9 files) |
| `npx playwright test` (web, focused pre-freeze) | **95/95 passed** (4.5 m), including `web-parity.spec.ts` 3/3 and the users/outlets dialog focus-return checks |
| `web-parity.spec.ts` responsive sweep | 11 routes × 320/390/768/1024/1440: page `scrollWidth <= innerWidth`; 44 px control minimum; stacked records visible and table hidden below 768; no clipped record values |
| `web-parity.spec.ts` axe sweep | 55 back-office route-width + 5 login = **60 axe analyses**, 0 WCAG 2.1/2.2 A/AA violations |
| `bash scripts/check.sh` | recorded in §7.42 (frozen candidate) |

**Preserved:** API route handlers, auth/session, RBAC and outlet scoping, customer/vehicle phone masking and edit-only full detail, settings/branding writes, inventory stock-in/adjustment/ledger/transfer actions, audit read-only behavior, money/stock/report calculations, and Zod validation. No schema, migration, seed, contract, dependency, CI, hook, Compose, ADR/PRD/decision/work-package, mobile, or brief change. No production/staging action and no brief deletion.

**NOT VERIFIED**
- **Mobile app:** out of scope; no mobile screen, device, or bundle was changed or run.
- **TalkBack:** NOT VERIFIED; no screen-reader session on hardware.
- **80 mm printing/preview:** NOT VERIFIED; no thermal hardware and no claim.
- **Real usability testing:** none; axe and viewport measurement are automated evidence.

**Residual risk:** responsive tables render an inactive duplicate of already-authorized row DOM (`display:none`) to preserve table semantics; no new field or access is introduced. Orders keeps its own stacked list, so any future order-list redesign must update both the feature list and its `stacked={false}` contract. The unused WP3 CSS layer and `--auth-*` aliases were removed in the same change; no dead legacy rules remain.

### 7.42 P0 web parity frozen aggregate gate (2026-12-01)

**Command:** `bash scripts/check.sh` on the frozen candidate. **Result:** `All gates passed.` (362.16 s; exit 0; final run after the designer copy correction, dead-WP3-CSS removal, and dialog backdrop-dismissal guard). The completion audit covered the same candidate **before** those presentation-only corrections; the designer and QA re-confirmed the corrected 403 copy and test coverage afterward. The build tail emitted every API and page route, including `/audit`, `/settings`, `/users`, `/outlets`, `/inventory/transfers`, and `/login`.

A designer re-review of the audit/settings 403 repair found one copy-accuracy residual: the audit-denial hint claimed every page attempt was logged, while the page guard is `can()` + `forbidden()` and writes no audit row. The sentence was removed (recovery guidance only), `settings` copy was already accurate, and the focused `reports-audit-settings` + `web-parity` rerun passed **16/16**. The final gate above ran after that edit.

| Gate evidence | Observed |
|---|---|
| Focused web typecheck / lint | green before freeze |
| Focused web unit | 141/141 (15 files) |
| Focused web integration | 207/207 (9 files) |
| Focused web E2E | 95/95 (4.5 m), including 60 axe analyses and the dialog focus-return checks |
| Aggregate gate | `All gates passed.`; license, typecheck, lint, unit, integration, E2E, and build steps completed in the documented order |
| Working tree after build | `apps/web/next-env.d.ts` byte-identical to HEAD; no generated artifact left in the diff |
| Dead legacy CSS | WP3 `.wp3-*` rules and `--auth-*` aliases removed; no product TSX or CSS consumer, and the pre-token hex palette is gone from `globals.css` |

**Gate verdicts:** designer PASS after the audit/settings 403 repair; reviewer PASS after the focus-return, dialog-body, and unlock-remount repairs (focused re-review confirmed all three); security-reviewer PASS with no blockers; completion-auditor `complete` with no blocking omissions. **Not run:** `scripts/ci-local.sh` (no CI-path change). **NOT VERIFIED:** mobile app, TalkBack, 80 mm printing, real-device and real-usability behavior. No push, deploy, production access, or brief deletion.

### 7.43 Meja v6 mobile legacy-screen parity (2026-12-01, branch `feat/meja-mobile-legacy`)

**Scope:** the remaining non-Meja mobile surfaces now use the same `apps/mobile/src/ui` primitives, tokens, typography, status pills, sheets, and money/plate styles as the five tabs, sale, payment, and receipt. No API route, contract, schema, migration, seed, auth server, outlet scoping, money/stock/payment domain, P6 transfer, P7 report/export, web UI, dependency, CI, hook, Compose, ADR, PRD, decision policy, work-package, or brief file changed. No real device or emulator was used.

**Screens migrated:** `masuk`, `pin-baru`, `kunci`, `keluar`, `konflik/[clientKey]`, `kendaraan/index`, `kendaraan/[id]`, `pilih-pelanggan`, `pilih-kendaraan`, `sinkron/index`, `PrinterPicker`, `PrintFailureSheet`.

**Primitives added:** `LoadingState` (visible transient-operation label plus spinner) and `RecordRow`/`DetailRow` (48 dp rule rows, selection rail plus check, label/value line) in `src/ui`. **Dead legacy primitives removed:** `forms.Screen` and `forms.ErrorState`, which had no remaining consumer after the migration. Shared token-based controls (`Button`, `TextLink`, `Field`, `Notice`, `Card`) remain because the §7.39-approved tabs still consume them; the legacy `chrome.Header`/`chrome.Money`, `forms.LoadingState`/`EmptyState`/`ErrorState`/`Badge`/`SectionTitle`, and `forms.Screen` are no longer used by any migrated screen.

**Behavior preservation evidence (focused Jest/RNTL):**
| Surface | Preserved behavior asserted |
|---|---|
| Masuk | Empty-submit refusal, trimmed identifier, role-home redirect, `NetworkError` copy, server field errors, session notice. |
| PIN/lock | Disabled-until-six-digits with reason, enter/confirm mismatch reset, secure-store failure, auto-submit at six digits, wrong-PIN message, locked-out `forgetDevice` + password route, pending-queue and sync-error notes. |
| Keluar | Queue-loss warning, reason gate, explicit `signOut({ discardUnsynced: true })`, failure stays on screen, sync-first and stay actions. |
| Konflik | Cashier override denial, Admin override after minimum reason, offline refusal, void confirmation with refund amount, resolved/voided notice and receipt link, leave confirmation. |
| Kendaraan | Outlet-scoped read, loading/empty/error/offline/unavailable states, no-result vs empty-cache copy, retry, row navigation, cached history render, stale-refresh notice, uncached refresh failure with retry, uncached-offline empty state. |
| Pickers | Masked phone only, selection state, customer/vehicle writes (vehicle also selects its owner), general-customer/no-vehicle actions, no-result vs empty vs read-failure states, outlet-less denial, cached-search label, retry. |
| Sinkron | Offline disablement, conflict/retry routing, idempotent retry calls, foreign/preserved outlet counts, global error with rows intact, manual-refresh connection gate. |
| Printer | Loading/empty/error/busy exclusivity, busy row semantics, focus title, and bottom-inset footer preserved after the visual migration; failure sheet keeps retry/PDF/share/close and offline fallback copy. |

**Verification observed**
| Command | Result |
|---|---|
| `npm run test:unit --workspace @workshop-pos/mobile` | 209/209 passed, 29 suites (63 new tests: 62 in seven new focused files plus the printer busy-state case) |
| `npm run typecheck --workspace @workshop-pos/mobile` | green |
| `npm run lint --workspace @workshop-pos/mobile` | green |
| `npm run test:integration` | 335/335 passed (web 207, auth 50, db 78; 9 + 1 + 8 files) |
| `bash scripts/check.sh` | **PASS** — `All gates passed.` in 382.04 s on the frozen candidate after the completion audit. License `PASS: no disallowed runtime licenses`; typecheck and lint green; unit 711 (mobile 209 in 29 suites, web 141 in 15 files, auth 208 in 4, contracts 79 in 6, core 57 in 6, db 11 in 2, design-tokens 6 in 1); integration 335 (web 207 in 9 files, auth 50 in 1, db 78 in 8); Playwright Chromium 95/95 (4.7 m); production build emitted all API and page routes |

**Gate verdicts:** **designer PASS** after one repair round (long-content shrink/wrap, no-result vs empty vs offline vs outlet-denied copy, cached-vs-uncached history failure with retry, and sheet bottom insets; all four blockers closed on re-review). **reviewer PASS** with no blockers; two P3 notes repaired (printer row busy semantics, picker outlet-less truthfulness) and the reviewed tree re-checked. **security-reviewer PASS** with no blockers; notes are pre-existing defense-in-depth items or cosmetic and are listed under residual risk. **completion-auditor `complete`** with no blocking omissions; it independently cross-checked the 209/63/29 counts, the removed dead primitives, boundary discipline, and the corrected §9 note. **Frozen aggregate gate:** `All gates passed.` (382.04 s). **Not run:** `scripts/ci-local.sh` (no CI-path change).

**Residual risk (non-blocking):** the pre-existing `getQueueItem(db, clientKey)` fallback is not outlet-filtered, so a deep link can render a preserved foreign-outlet conflict; the server still re-scopes and enforces RBAC on resolution. `getVehicleHistory` reads by vehicle id only as defense-in-depth; the screen refuses to load without an active outlet and outlet-scoped caches are cleared on switch/sign-out. The Bluetooth address appears as a printer subtitle and TalkBack hint (hardware identifier, not personal data). The destructive-exit count trusts the route parameter for copy only; the actual purge and reason gate are unchanged. Server error text is rendered as-is today and contains no identifier echo. A pre-existing gitleaks `generic-api-key` match on an `idempotencyKey` test string in `apps/web/tests/inventory-transfers.integration.test.ts` is outside this change set and was not modified; the changed mobile tree scans with zero findings.

**NOT VERIFIED:** real Android device visual render, TalkBack, and 80 mm printing remain **NOT VERIFIED** by founder decision and hardware availability. No screenshot, emulator, or hardware output is claimed. Tablet visual render is likewise unverified.

### 7.44 Meja v6 real-device pilot — Infinix X6882, 58 mm, two blocking defects (D1, D2) and two recorded defects (D3, D4) (2026-12-01, worktree `test-meja-v6-device-pilot`)

**Task class:** `sensitive` verification-only (real-device auth/PIN, offline sale, payment/receipt money, customer/vehicle data on screen, Bluetooth printing). Brief `.brief/meja-v6-real-device-pilot.md`. Only these three documents changed (this section plus §9 item 7, `docs/ops/handover-evidence.md` §WP9D, and `docs/ui/a11y-audit.md` §5.1). No application, test, schema, migration, contract, dependency, CI, hook, Compose, ADR/PRD/policy/work-package, or brief file changed; `scripts/check.sh` and the test suites were not run because no code changed.

**Candidate and environment**

| Item | Observed |
|---|---|
| Commit | `ff6753b7dbc2430c3aa986721ff85d4a5a420b97` (`feat(mobile): migrate legacy screens to Meja v6 language (#32)`) |
| Device | Infinix X6882, Android 14 (SDK 34), 1080 × 2460 px at 480 dpi (360 × 820 dp); `adb devices -l` state `device`; no emulator/AVD booted |
| Build/install | `npx expo run:android --device <serial> --no-install` from `apps/mobile` with `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`; prebuild generated the gitignored `android/` tree; debug APK `app-debug.apk` installed over app 0.1.0 (versionCode 1) |
| APK size | **84,578,381 bytes** (`stat` on `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`, 2026-12-01 15:29) |
| Server/data | Next.js dev server on `127.0.0.1:3201` reached by the device through `adb reverse tcp:3000 tcp:3201`; disposable `workshop_pos_v6pilot` database (migrate + seed + synthetic account provisioning); one extra synthetic outlet created to exercise the outlet switcher. Synthetic fixtures only; no credential, PIN, token, or real personal data in the repository (the out-of-repo evidence bundle held a disposable dev-session cookie that was deleted after the run) |
| Cold start | Method: `adb shell pm clear com.example.workshoppos` → `am force-stop` → `am start -W -n com.example.workshoppos/.MainActivity`. First run after app-data clear: `LaunchState: COLD`, **TotalTime 3841 ms**, WaitTime 3859 ms (session output; not persisted); first interactive screen was the login form. A later process cold start with the session retained measured **TotalTime 1622 ms**, WaitTime 1631 ms (`LaunchState: COLD`); a warm launch measured 165 ms (session output; not persisted). The second `am start -W` output is retained in the seller-workstation evidence bundle. This is a **debug build loading its JS bundle from Metro**, not a release APK, so these are dev-build values, not production cold-start targets |
| Dev-only noise | One collapsed LogBox warning (`ROUTE_NAMES_CHANGED ... development-only warning`) appeared after the first login; a JS reload cleared it. It is a development-build diagnostic, not a production claim |

**Flow matrix.** Convention: a surface is `FAIL` when a blocking defect (D1/D2) is reproduced there; `PASS with defects` when only a recorded non-blocking defect (D3/D4) applies.

| Flow | Result | Observed detail |
|---|---|---|
| Launch / login | **PASS** | Login form rendered; synthetic Owner credentials accepted; PIN enrollment (enter + confirm) completed; Beranda opened with the Owner role |
| PIN lock / wrong PIN / unlock | **PASS** | Backgrounding and relaunching showed `Perangkat terkunci`; a wrong 6-digit PIN produced `PIN salah. Sisa 4 percobaan sebelum jeda.`; the correct PIN unlocked to Beranda |
| Logout / sign-out | **NOT EXERCISED** | Verification stopped at the defect below before the sign-out leg |
| Five tabs (Owner) | **PASS** | Beranda, Pesanan, Jual (center), Stok, Lainnya rendered in the bottom bar; each opened |
| Mechanic tab variant | **NOT VERIFIED** | The role-dependent four-tab layout (no Jual) was not signed in during this run |
| Beranda summary / menu | **FAIL (D1; D3 recorded)** | Empty-outlet state showed explicit `Rp 0` / `0` plus “Tidak ada tindakan”; after sales, summary showed `Rp 277.500` / `1` while the server held two paid orders (D1). `Perlu tindakan 0` sat above a `Perlu tindakan` section containing `Stok menipis` (D3). Menu grid showed Pelanggan and vehicles |
| Jual product grid | **PASS (single-product data)** | `BRK-001 Kampas rem depan`, `Stok 20/19`, `Rp 250.000`, Spare part/Jasa filters, customer/vehicle selectors. The seed has one product and one service, so multi-tile density and long product names were **NOT VERIFIED** |
| Phone cart bar / sheet | **PASS** | Cart bar `Jual · Keranjang · 1 item`, `Rp 277.500`; sheet showed line, stepper, Hapus, subtotal 250.000, PPN 11% 27.500, total 277.500, `Lanjut bayar` |
| Offline state | **PASS** | Airplane mode: chip `Offline`, banner “Transaksi tetap bisa dibuat…”, stock label `Stok sementara 19` |
| Empty state | **PASS** | Outlet without catalog: Beranda `Rp 0`/`0` with an explicit no-action message; vehicle history `Belum ada riwayat`; the post-defect Pesanan empty state is a D1 symptom, not an empty server, and its “Muat ulang saat online…” copy is not state-aware (D1) |
| Error state | **PARTIAL** | Printer picker with Bluetooth off showed the explicit Bahasa error `Bluetooth mati. Nyalakan Bluetooth lalu coba lagi…` plus `Muat ulang`; the state was read from the accessibility hierarchy, not captured in a screenshot. A server/network catalog error was not exercised before the stop |
| Payment hero / keypad / change | **FAIL (D2)** | The hero/arithmetic are correct (Sisa tagihan 277.500; tender 300.000 → Kembalian **22.500**; `Tagihan sudah tertutup` after applying), but the 4×3 keypad is vertically clipped at 360 dp and `Tambahkan pembayaran` renders below the fold with no scroll affordance, so the tender cannot be applied without discovering a hidden scroll; `Uang pas` also sets the amount without applying it |
| Sale commit / receipt | **PASS** | `INV/2026/000001`; receipt band total 277.500, change 22.500; 58 mm · 32 kolom preview with 32-dash rules, right-aligned `Rp 250.000`/`Rp 27.500`/`Rp 277.500`, `Tunai diterima Rp 300.000`, `Kembali Rp 22.500`; server confirmed one PAID order, total 277500, and stock 20→19 |
| Receipt share | **PASS** | Android share sheet offered `struk-INV-2026-000001.txt` |
| Receipt PDF | **PASS** | `Simpan PDF` produced a 13,313-byte PDF; extracted text shows `OUTLET PUSAT`, 32-dash rules, `SALINAN`, `INV/2026/000001`, totals 250.000/27.500/277.500, `Tunai diterima Rp 300.000`, `Kembali Rp 22.500` |
| 58 mm printer | **APP-REPORTED PASS only** | Bonded `RPP02N` appeared as the only listed printer after the Android 12+ Bluetooth permission was granted; two jobs (online reprint, offline local receipt) returned `Struk dikirim ke printer.` Physical paper alignment/cut/legibility was **NOT VERIFIED** (no photograph/observation of the paper in this session) |
| Offline local receipt | **PASS** | Header `Struk lokal`; stamp `SALINAN LOKAL — BELUM TERSINKRON`; local reference; 32-column wrap of `B1234XYZ Honda Beat 110`; exact-cash total 277.500; app-reported print success |
| Pesanan list / detail | **FAIL (D1)** — initial render and detail PASS | Local queue (2, Tersinkron) and server rows rendered; detail showed status, subtotal, PPN, total, paid, sisa 0, line and cash payment. After opening details, the cached list rows became detail-shaped and disappeared from the server list (D1) |
| Stock conflict / override | **PASS** | Server stock forced 19→0 while one offline unit was queued; sync surfaced `Stok tidak mencukupi: lokal 1, server 0`, blocking, total 277.500, refund-on-void 277.500; Owner override with a ≥10-character reason produced `INV/2026/000002` and ledger `SALE_DECREMENT 0→-1 override=true` |
| Stok tab | **PASS** | `Stok server · 01 Des 2026 15.58 WIB`, product `BRK-001`, stock `19`, `Server`, Semua/Menipis filters, `0 menipis` before the override |
| Pelanggan | **PASS** | `Budi Santoso`, phone masked `0812••••7890 · 1 kendaraan` |
| Kendaraan & detail | **PASS** | `B1234XYZ`, `Honda Beat 110 · Budi Santoso`; detail showed `Honda Beat 110 · 2021`, customer, `0` visits, `Rp 0`, empty-history copy |
| Customer/vehicle pickers | **PASS** | Customer picker offered general customer and Budi with masked phone; vehicle picker offered `Tanpa kendaraan` and `B1234XYZ · Honda Beat 110 · Budi Santoso`; both selections returned to Jual |
| Outlet switch | **PASS (switch), unavailable path NOT EXERCISED** | Two synthetic outlets listed; switching to `Outlet Pusat` returned `Outlet diganti ke Outlet Pusat. Data lokal dimuat ulang.` and the new outlet data loaded. Inactive-outlet and offline-switch refusals were not exercised before the stop |
| Sync pending | **PASS** | Offline sale queued; reconnect auto-synced; queue cleared; server order count incremented once (no duplicate) |
| Tablet layout | **NOT VERIFIED** | No tablet available; no emulator substitute |
| TalkBack | **NOT VERIFIED** | Excluded by the founder; no session run and no accessibility sign-off |
| 80 mm printing/preview | **NOT VERIFIED** | No 80 mm hardware; no claim |

**Parity note (recorded, not fixed):** `apps/mobile/app/pesanan/[id].tsx` and `apps/mobile/app/pelanggan/index.tsx` still import the legacy `chrome.Header`/`chrome.Money`/`forms` primitives and `theme.color.bg.canvas`. They rendered correctly in this run, but they are not on the Meja v6 primitives listed in §7.43; the pilot does not claim every observed screen is Meja. Designer follow-up only. **Closed by §7.46.**

**DEFECT D1 (blocking) — opening an order detail removes that order from the cached list and the home summary**

- **Symptom:** After an order’s detail screen is opened, the order disappears from the Pesanan “Pesanan server” list and from the Beranda sales/transaction summary, even though the server still returns it. With both test orders opened, Pesanan showed `Belum ada pesanan tersimpan / Muat ulang saat online…` while the device was **Online** and `GET /api/v1/orders` returned `total: 2`.
- **Reproduction (observed, in this timeline):**
  1. 15:58 — the first online sale `INV/2026/000001` was created; its detail was opened at 16:02, when it was the only paid order, and the list still showed it then.
  2. 16:04 — the local offline sale was recorded; the server `INV/2026/000002` was created at 16:06:47 after the conflict override, so the server then held **two** PAID orders.
  3. 16:10 — after unlock, Beranda showed `Transaksi 1` while the server had two; the Pesanan server section showed only `INV/2026/000002`, because `INV/2026/000001` had been detail-cached at step 1.
  4. 16:12 — opening `INV/2026/000002` detail and pulling to refresh left Pesanan’s server list **empty** (`Belum ada pesanan tersimpan`) while Online.
  5. Device cache inspection: both `cached_orders` rows are `detail=1` with detail-shaped payloads; a list refresh cannot overwrite them.
- **Root-cause evidence (code read, not patched):** `cacheOrderDetail` writes the detail payload into `cached_orders.payload` and sets `detail=1` (`apps/mobile/src/db/repository.ts`); `cacheOrders` only updates rows `WHERE cached_orders.detail = 0`, so a detail-cached row is never restored to a list payload. `listCachedOrders` returns every row, and `orderListItemSchema.safeParse` silently drops detail-shaped rows (missing `lineCount`, `customerName`, `vehiclePlate`, `technicianName`) in Beranda and Pesanan.
- **Evidence (seller-workstation bundle, outside the repository):** `29-pesanan-detail.png` (detail opened when one order existed), `50-after-unlock.png` (`Transaksi 1` while the server had two), `51-pesanan-after-detail.png` (only `INV/2026/000002` left in the server list), `52-pesanan-refreshed.png` (empty server list while Online), `device3.db` (`detail=1` on both rows) and `server-orders.json` (`total: 2`). The bundle held a disposable local session cookie (deleted after the run) and a printer screenshot; neither is shipped or reproduced in the repository.
- **Impact:** silent under-count of paid sales and a vanishing device order list after any detail view; a cashier can believe there are no server orders. The empty copy (“Muat ulang saat online…”) also renders beside an `Online` chip, so the D1 fix must make that copy state-aware. Fix belongs in a separate **sensitive** task (cache payload separation or list projection), with a regression test that opens a detail, reloads, and asserts the list row survives. Brief: `.brief/fix-meja-v6-device-defects.md` (primary checkout).

**DEFECT D2 (blocking, 360 dp payment layout) — keypad and the apply-tender control do not fit**

- **Symptom:** at 360 × 820 dp the payment screen shows only ~36 of the 56 dp bottom keypad row; the key faces are cut at the viewport boundary, `Tambahkan pembayaran` (and the limit message) are entirely below the fold, and there is no scroll indicator or pinned apply action. The visible note says “Tambahkan pembayaran sampai sisa tagihan Rp 0.” while the control it names is off-screen.
- **Consequence:** tapping `Uang pas` sets `Uang diterima Rp 277.500` / `Kembalian Rp 0`, but `Sisa tagihan` stays 277.500 and `Bayar` stays disabled until the hidden button is applied. `docs/ui/cross-platform-redesign.md` §5.3 requires “keypad fully visible at 360”.
- **Evidence:** `16-payment.png`, `17-payment-tender.png`, `18-payment-exact.png`, `19-payment-change.png`, `20-receipt.png`; the applied-tender state was only reached after an upward swipe.
- **Extra evidence:** `bayar.tsx` sets `limitMessage` through `onLimit` and never clears it, so `Maksimal 12 digit.` can persist after the value drops below the limit. Include that in the D2 fix.
- **Triage:** separate sensitive fix task; do not patch here.

**DEFECT D3 (Beranda action KPI contradicts the action list)**

- **Symptom:** `50-after-unlock.png` shows `Perlu tindakan 0` in the summary strip and then a `Perlu tindakan` section containing `Stok menipis` (1 product), at the same time. The summary KPI is `actionCount = queueCount` only (`apps/mobile/app/(tabs)/index.tsx`), while the section lists conflicts, pending sync, and low stock. The spec hierarchy also puts action items first; the implementation renders the four summary cells first, pushing the action section below the first viewport at 360 dp.
- **Evidence:** `10-beranda.png` (consistent zero case), `50-after-unlock.png` (contradiction).
- **Triage:** separate sensitive fix task; do not patch here.

**DEFECT D4 (money copy) — add-to-cart total excludes PPN**

- The add-to-cart line reads `Kampas rem depan ditambahkan. Total Rp 250.000.` while the cart total is `Rp 277.500`. `apps/mobile/app/(tabs)/jual.tsx` computes `pricing.total + item.price`, mixing a taxed total with an untaxed price. This is visible money copy and the same string is the live-region announcement, not a cosmetic note. Evidence: `14-cart-bar.png`, `36-offline.png`.
- **Triage:** include in the same sensitive fix task.

**Harness note (cause not established):** six rapid ADB taps on the lock keypad advanced one dot while taps spaced ≥1.1 s worked. `NumericKeypad.press` derives the next value from the rendered `value` prop (no functional updater/ref), so cadence sensitivity is a component property; whether it is a product input bug is **not established**. The D2/D4 fix task should test rapid input on the payment and lock keypads.

**NOT VERIFIED:** logout/sign-out, network/catalog error state, inactive-outlet and offline outlet-switch refusals, physical 58 mm paper output (alignment, cut, legibility), TalkBack, 80 mm, tablet layout, iOS. No production, staging, push, deploy, or brief deletion was performed. No application/test/schema/CI change.

**Next gate:** open a separate sensitive fix task for D1–D4 (brief `.brief/fix-meja-v6-device-defects.md` in the primary checkout); re-run the pilot’s payment/Beranda/Pesanan legs on the fixed candidate and photograph the 58 mm paper. D1 and D2 are blocking; D3 and D4 are recorded non-blocking defects; none are cosmetic notes.

### 7.45 Meja v6 D1-D4 fix and 360 dp re-check — Infinix X6882 (2026-12-01, worktree `fix-meja-device-d1-d4`)

**Task class:** `sensitive` (money copy, payment surface, offline cache visibility, Beranda sales summary, customer/vehicle fields in cached payloads). Brief `.brief/fix-meja-v6-device-defects.md`. Production changes are limited to `apps/mobile/src/db/{schema,repository}.ts`, `apps/mobile/src/ui/money.tsx`, `apps/mobile/app/jual/bayar.tsx`, `apps/mobile/app/(tabs)/{index,jual}.tsx`, plus four regression tests under `apps/mobile/tests/` and this documentation. No API, contract, server schema/migration, auth/RBAC, money/stock formula, printer transport, web, P6/P7, dependency, CI, hook, Compose, ADR/PRD/decision-policy/work-package, or brief change.

**Defects and fixes**

| Defect | Fix | Files |
| --- | --- | --- |
| **D1** — a cached order detail made the PAID row disappear from Pesanan and Beranda because the detail payload replaced the list payload and `cacheOrders` refused `detail=1` rows | `cached_orders` now keeps the list payload in `payload` and the offline detail in `detail_payload`; every list refresh repairs `payload` without touching the detail; `getCachedOrder` prefers the detail; the migration adds the column and projects legacy `detail=1` rows, while malformed rows become list-only. A detail opened for an order missing from the list gets a projected list row. | `apps/mobile/src/db/schema.ts`, `apps/mobile/src/db/repository.ts` |
| **D2** — at 360 dp the keypad was clipped and `Tambahkan pembayaran` sat below the fold, so `Uang pas` left `Bayar` disabled with no visible action | The apply-tender control moved into the pinned action bar; the hero is compact but keeps the dark balance block, method control, quick amounts, and 56 dp keypad; the keypad fit is verified on the device. The apply action is disabled with a visible label reason (`Masukkan jumlah`, `Isi referensi`, `Melebihi sisa`) and enabled for valid input. The hero now reports the applied received/change (not the cleared keypad buffer), keeps `numeric.xl` with fit-to-width so long values shrink instead of clipping, shows the raw typed digits first in the label, and the `Maksimal 12 digit.` message clears on any amount change. Blocking errors/vehicle notices render above the pinned bar; `Offline` is visible in the job strip. | `apps/mobile/app/jual/bayar.tsx` |
| **D3** — `Perlu tindakan 0` sat above a rendered `Stok menipis` row | The KPI counts exactly the rendered action rows (conflict + pending sync + low stock) and uses the same booleans for rendering. Beranda order (summary → actions → menu) is unchanged. | `apps/mobile/app/(tabs)/index.tsx` |
| **D4** — add-to-cart copy said `Rp 250.000` while the cart bar said `Rp 277.500` | The announcement is emitted after the cart pricing recomputes, uses `pricing.total` (the same taxed total the cart bar renders), and is cleared when the cart empties so a checkout/removal cannot leave stale copy. | `apps/mobile/app/(tabs)/jual.tsx` |

**Regression tests (fail before, pass after)**

| Defect | Test | Before | After |
| --- | --- | --- | --- |
| D1 | `apps/mobile/tests/order-detail-cache.test.ts` — detail cache → list parse/refresh → row survives; offline detail preserved; legacy ALTER path and malformed row | `Expected true, received false` (detail-shaped row failed `orderListItemSchema`) | pass |
| D2 | `apps/mobile/tests/payment-screen-360.test.tsx` — apply control in the pinned bar, disabled reason, `Uang pas` → apply → `Bayar` enabled, applied hero truth, limit-message clear, offline status | `Unable to find testID payment-action-bar`; stale limit message | pass |
| D3 | `apps/mobile/tests/beranda-action-count.test.tsx` — KPI equals rendered rows (1 low stock; 3 with conflicts + sync) | `Unable to find Perlu tindakan: 1` / `:3` | pass |
| D4 | `apps/mobile/tests/jual-add-announcement.test.tsx` — announcement equals the cart-bar total and clears when the cart is emptied (2 tests) | `Unable to find ... Total Rp 277.500` | pass |

**Automated evidence (run in this worktree)**

- `npm run test:unit --workspace @workshop-pos/mobile` — **33 suites, 218 tests passed**.
- `npm run typecheck --workspace @workshop-pos/mobile` — pass.
- `npm run lint --workspace @workshop-pos/mobile` — pass.
- `bash scripts/check.sh` on the frozen candidate — **PASS**, exit 0, 334.37 s, final line `All gates passed.` License report 1,779 locked packages; typecheck and lint clean across seven workspaces; unit **720** (mobile 218, web 141, auth 208, contracts 79, core 57, db 11, design-tokens 6); integration **335** (web 207, auth 50, db 78); Playwright Chromium **95 passed**; Next.js production build compiled. An earlier attempt stopped before E2E assertions because the device-run Next dev server still held port 3201; it was stopped, and the gate was rerun on the committed code plus this follow-up fix. `scripts/ci-local.sh` is not present in this tree, so it was not run.

**Gate verdicts:** designer initially **BLOCKED** on the payment hero money truth, hero hierarchy, disabled-action reason, and offline visibility; the repair was re-reviewed with **B1/M2/M3/M4 PASS** and **M1 PASS at default size**, whose remaining font-scale width risk is now addressed by `Money fit` (`adjustsFontSizeToFit` with `minimumFontScale` 0.7) on the hero values. `reviewer` **PASS WITH MINORS** (malformed legacy row downgraded to list-only, legacy `ALTER` path test added, payment-method heading role restored, generated dev-server artifacts reverted). `security-reviewer` **PASS WITH MINORS** (pre-existing ID-only `getCachedOrder` scope and no detail TTL recorded as residual). `completion-auditor` **COMPLETE WITH RECORDED RESIDUALS**, with no blocking omissions. The final `Money fit` delta was a focused follow-up to the same repair, not a new feature.

**Real-device evidence (Infinix X6882, Android 14, 1080 × 2460 px at 480 dpi = 360 × 820 dp, gesture navigation; no emulator)**

- Environment: disposable `workshop_pos_d1d4` database migrated, seeded, and provisioned with synthetic fixture accounts; Next.js dev server on `127.0.0.1:3201` via `adb reverse tcp:3000 tcp:3201`; Metro on `adb reverse tcp:8081 tcp:8081`. All data synthetic; no credential, PIN, token, serial/MAC, or real personal data is recorded here. Captures were kept outside the repository and are not shipped.
- **D1:** created two PAID orders (`INV/2026/000001`, `INV/2026/000002`, Rp 277.500 each). Opened both details, returned to Pesanan, tapped `Muat ulang`: both server rows remained visible. Airplane mode: both rows remained and the cached detail opened with the full line/payment breakdown; after reconnecting and refreshing, both rows remained. Beranda showed `Transaksi 2` and `Penjualan Rp 555.000` while the server held two PAID orders.
- **D2:** payment at 360 × 820 dp rendered all four 56 dp key rows and `Hapus semua` above the pinned bar; the action bar showed the apply action. `Uang pas` produced `Uang diterima · 277500` / `Rp 277.500`, enabled `Tambahkan pembayaran`, and applying it enabled `Bayar Rp 277.500`. A cash tender of Rp 300.000 showed `Diterima Rp 300.000` / `Kembalian Rp 22.500` after applying and the settle notice included the change.
- **D3:** after a product-API stock adjustment from 18 to 2 on the disposable database, Stok showed `2` and Beranda rendered `Perlu tindakan 1` above the `Stok menipis` row.
- **D4:** adding the product announced `Kampas rem depan ditambahkan. Total Rp 277.500.` with the cart bar at `Rp 277.500`.
- **58 mm:** the bonded `RPP02N` was listed after the Android 12+ permission and a reprint returned `Struk dikirim ke printer.` with the `SALINAN` stamp. Physical paper alignment/cut/legibility is **NOT VERIFIED** (no photograph/observation of the paper in this session).

**NOT VERIFIED:** physical 58 mm paper, TalkBack (founder-excluded), 80 mm printing, tablet layout, system font-scale variations, iOS. No push, deploy, production/staging access, or brief deletion was performed.

**Residual risks (not fixed in this task):** `getCachedOrder` remains ID-only rather than outlet-scoped (pre-existing; the detail route is reachable from the app scheme, and a failed purge during outlet loss could leave a previous outlet's detail readable on the same device); the cached detail has no age cap or rewrite on server-side void/anonymization (matches the documented purge-on-switch/sign-out model); the legacy Pesanan empty-state copy is still not state-aware while online (outside the brief's owned paths).

---

### 7.46 Meja v6 order-detail and customer-list parity closure (2026-12-01, worktree `fix-meja-order-customer-parity`)

**Task class:** `sensitive` (order-detail and customer-list PII, outlet context, shared mobile primitives). Brief `.brief/meja-v6-mobile-order-customer-parity.md`. Production changes are limited to `apps/mobile/app/pesanan/[id].tsx`, `apps/mobile/app/pelanggan/index.tsx`, `apps/mobile/src/ui/notice.tsx` + `src/ui/index.ts`, `apps/mobile/tests/order-customer-parity.test.tsx`, and this documentation. No API, contract, schema, migration, seed, auth server, money/stock/payment domain, printer transport, web, P6/P7, dependency, CI, hook, Compose, ADR/PRD/decision-policy/work-package, or brief change. D1–D4 cache/payment/Beranda/cart fixes from §7.45 were not touched.

**Parity closure**

| Surface | Change | Preserved |
|---|---|---|
| `app/pesanan/[id].tsx` | Removed `chrome.Header`/`chrome.Money` and `forms.Badge`/`Divider`/`EmptyState`/`Notice`/`SectionTitle`; now composes `Screen`, `FrameHeader`, `SectionHeader`, `StatusPill`, `Money`, `Plate`, `DetailRow`, `Skeleton`, `EmptyState`, `ErrorState`, and the new `src/ui` `Notice`; background is `surface.canvas`. The status is one text-bearing pill instead of a duplicate title+badge. Identity is a two-line customer name plus a separate mono plate and brand/model caption. Money rows use `Money fit` inside `DetailRow`'s shrinking value cell. | Fetch/cache effect, schema parsing, `endpoints.orderDetail`, `cacheOrderDetail(activeOutletId)`, status, customer/vehicle/technician, subtotal/conditional discount/PPN/total/paid/balance, lines, payments, empty-payments state, cached list-summary fallback, and retry are unchanged. Timeline/refunds/receipt links were never rendered by this screen and were not added or removed. |
| `app/pelanggan/index.tsx` | Same `Screen`/`FrameHeader`/`Skeleton`/`EmptyState`/`ErrorState`/`Notice` language; token-styled non-pressable rows (no invented detail route); four distinct read states. | Only `phoneMasked` renders; `listCustomers(db, activeOutletId, query)` stays outlet-scoped; the read is skipped when the outlet is missing or unavailable; late results are cancelled; rows were non-pressable and stayed non-pressable. |
| `src/ui/notice.tsx` | Token-driven inline notice (tone/title/message/action, `polite` live region, `assertive` for danger), exported from `src/ui/index.ts`. Both screens needed the same banner. | Visually identical to the legacy token-based `forms.Notice`; legacy consumers remain until their own brief migrates them. |
| `tests/order-customer-parity.test.tsx` | 15 RNTL tests across both screens and the shared notice. | Covers 12-digit money, 64-character customer/line names, masked phone, outlet scope and the unavailable-read guard, no-result vs empty vs read-failure vs offline, retry, cached summary during loading and after a failed refresh, no-cache error retry, offline empty state, order without customer/vehicle/payment. |

**Automated evidence (run in this worktree, after the repair round)**

| Command | Observed |
|---|---|
| `npx jest tests/order-customer-parity.test.tsx --runInBand` | **15/15 passed** (1 suite) |
| `npm run typecheck --workspace @workshop-pos/mobile` | green |
| `npm run lint --workspace @workshop-pos/mobile` | green |
| `npm run test:unit --workspace @workshop-pos/mobile` | **34 suites, 233 tests passed** |
| `env -u NODE_ENV bash scripts/check.sh` (frozen candidate) | **PASS** — `All gates passed.` in 325.95 s; license report, repo-wide typecheck and lint, unit tests, integration tests, Playwright Chromium E2E, and the Next.js production build completed in the documented order |

Two earlier attempts in this session were not product failures: the interactive shell exported `NODE_ENV=development`, which makes `next build` abort while prerendering `/_global-error` (the build passes with that invalid external value unset; the repository command is unchanged), and one clean-env attempt hit the pre-existing time-bound flake in `apps/web/tests/reports.integration.test.ts` that filters audit rows by `createdAt >= startedAt` (it passed 29/29 in isolation, then the full gate passed). No repository change was made for either. `scripts/ci-local.sh` is not present in this tree and was not run (no CI-path change).

The two branch-order regressions found in review are locked by tests: a list-only cache stays visible while the online read is in flight and on failure (with the stale-refresh notice and retry), and the read guard is asserted with `listCustomers` not called.

**Real-device evidence (Infinix X6882, Android 14, 1080 × 2460 px at 480 dpi = 360 × 820 dp; no emulator)**

- Environment: `adb devices` state `device`; debug build loading its JS bundle from Metro on `127.0.0.1:8081`; Next.js dev server on `127.0.0.1:3201` through `adb reverse tcp:3000 tcp:3201`; disposable `workshop_pos_d1d4` database seeded with two PAID synthetic orders and one masked-phone customer; synthetic credential only, never written to the repository. Captures stayed outside the repository.
- Order detail (final bundle): `Dibayar` status pill, customer line, `Subtotal Rp 250.000`, `PPN 11% Rp 27.500`, `Total Rp 277.500`, `Dibayar Rp 277.500`, `Sisa Rp 0`, one spare-part line, one cash payment; Meja frame header, sections, and rules. Both fixture orders are `Pelanggan umum` with no vehicle, so the new plate/brand row is not exercised on the device.
- Customer list (final bundle): `Budi Santoso` with `0812••••7890 · 1 kendaraan`; no full phone shown. Airplane mode flipped the screen to the explicit cached-list notice (`Menampilkan pelanggan tersimpan. Pelanggan baru didaftarkan lewat aplikasi web.`); the no-result search state (`Tidak ditemukan` + reset) and the restored-online state were exercised earlier in the same session on this branch.
- Offline order detail: the cached body, line/payment breakdown, and offline notice rendered without the server; reconnecting removed the notice.

**Gate verdicts:** **designer PASS** after the repair round: B1 (cached summary hidden by the `loading`/`error` branch order) and B2 (offline notice claimed a mobile add/edit capability) closed on focused re-review; identity/plate, technician, skeleton, and search-input minors applied. **reviewer PASS** after the blocker re-review: the summary branch and its new tests lock the regression, and the reviewed tree was re-checked. **security-reviewer PASS** with no blockers: masked-only customer PII, unchanged order-detail PII, outlet-scoped read with an unavailable guard and cancellation, no new network/auth/secret/sink/dependency, and `safeParse` retained. **completion-auditor `complete`** with no blocking omissions, after independently re-running the focused 15/15 and mobile 34-suite/233-test counts and cross-checking D1–D4 separation, the pilot's not-pass status, and the NOT VERIFIED list. The only gate scan noise is the pre-existing gitleaks finding in `apps/web/tests/inventory-transfers.integration.test.ts` (PR #25, outside this diff).

**Residual risk (non-blocking):** two `Notice` implementations coexist until the remaining legacy screens are migrated (`src/components/**` is outside the brief's owned paths); `getCachedOrder` remains ID-only and not outlet-scoped (pre-existing, bounded by purge-on-switch/sign-out); customer rows are not synchronously cleared on an outlet switch while a local read is in flight (pre-existing, masked data only); these offline notices carry no cache timestamp because the reads expose none; the local search echoes unbounded typed text (pre-existing local-only text, never logged or sent); `payment.referenceNote` is staff-typed free text (pre-existing and unchanged); customer creation/edit remains web-only.

**NOT VERIFIED:** TalkBack (founder-excluded), physical 58 mm paper, 80 mm printing, tablet layout, system font-scale variations, dark mode, iOS, on-device 12-digit money and 60+ character names (asserted in RNTL only; device fixtures were six-digit and short), the order-with-vehicle plate row on device, and the loading/error/empty-payment/outlet-unavailable states on screen (asserted in RNTL). D1–D4 remain fixed by the separate §7.45 task; the overall Meja pilot remains **not a pass**.

---

### 7.47 Final phone/web pilot and mobile-tablet waiver — Infinix X6882 (2026-12-01, worktree `test-meja-final-phone-web-pilot`)

**Task class:** `sensitive` verification-only. Brief `.brief/final-phone-web-pilot-tablet-waiver.md`. No application, test, schema, migration, contract, dependency, CI, hook, Compose, ADR/PRD/decision-policy/work-package, or brief change. No `scripts/check.sh` or app test suite (no code change).

**Candidate and environment**

| Item | Observed |
| --- | --- |
| Candidate | `main` at `693d1cb` (`refactor(mobile): migrate order detail and customer list to Meja v6 (#35)`); installed debug app `com.example.workshoppos` 0.1.0 (versionCode 1), native shell installed/updated 2026-12-01 15:29, JS bundle served from Metro on the current tree (no native change between the shell build and `693d1cb`). Both dev servers were started in this worktree and their cwd was verified (`apps/mobile` for Metro, repo root for Next.js) |
| Device | Infinix X6882, Android 14 / SDK 34, 1080 × 2460 px at 480 dpi (360 × 820 dp); `adb devices -l` state `device`, USB; **no emulator/AVD created or used**; no resolution spoofing |
| Environment | Disposable `workshop_pos` database on loopback:55432 (E2E reset + seed), synthetic accounts and sales only; Next.js dev server on `127.0.0.1:3201` via `adb reverse tcp:3000 tcp:3201`; Metro on `127.0.0.1:8081`; all receipts/customer data synthetic |
| Printer | Bonded `RPP02N` (ESC/POS, 58 mm) present in Android Settings; no 80 mm unit |

**Phone flow matrix**

| Flow | Result |
| --- | --- |
| Password login (Owner) | **PASS** — fresh app data, login form, synthetic credential accepted |
| PIN enrollment and confirm | **PASS** — 6-digit synthetic PIN enrolled; `Lanjut` gated by six digits |
| Lock on process restart | **PASS** — relaunch showed `Perangkat terkunci`; correct PIN unlocked |
| Logout/sign-out | **NOT EXERCISED** — the pilot stopped at defect **D5** before the logout leg |
| Five tabs | **PASS** — Beranda, Pesanan, Jual (center), Stok, Lainnya |
| Mechanic four-tab variant | **NOT EXERCISED** — only the Owner shell was signed in; the Mechanic variant (no Jual) remains `NOT VERIFIED`, and the pilot stopped at D5 before a role switch |
| Beranda summary/actions/menu | **PASS** — `Transaksi 3`, `Penjualan Rp 832.500`, `Perlu tindakan 1` above the `Stok menipis` row; after the stock restore it showed `Perlu tindakan 0` / `Tidak ada tindakan` |
| Jual catalog/cart bar/sheet | **PASS** — `BRK-001` stock tile, add announcement `Total Rp 277.500` matching the cart bar, sheet totals and `Lanjut bayar` |
| Payment exact and cash change | **PASS** — before a tender the apply action was disabled with `Masukkan jumlah`; `Uang pas` → `277500 · Uang diterima` enabled it; a Rp 300.000 tender showed `Kembalian Rp 22.500` and enabled `Bayar Rp 277.500`; server order `INV/2026/000005` PAID 277500, payment CASH amount 277500 change 22500, stock 20→19 |
| Receipt preview/share/PDF | **PASS** — `58 mm · 32 kolom`, 32-dash rules, `Tunai diterima Rp 300.000` / `Kembali Rp 22.500`; share sheet offered `struk-INV-2026-000005.txt`; PDF share sheet offered `<uuid>.pdf` |
| 58 mm print | **APP-REPORTED PASS; PHYSICAL PAPER NOT VERIFIED** — Android 12+ nearby-devices prompt granted, picker listed only `RPP02N`, print returned `Struk dikirim ke printer.` and the reprint carried `SALINAN`. No paper capture/observation was made in this session, so alignment/cut/legibility are **NOT VERIFIED**. A physical observation brief is ready (`.brief/final-58mm-paper-observation.md`); the founder will observe the next print |
| Pesanan list/detail (D1) | **PASS** — four server rows survived opening `INV/2026/000004` and `Muat ulang`; detail showed status, customer/vehicle, subtotal/PPN/total/paid/balance, lines, no-payment state |
| Offline chip/banner/local sale | **PASS** — `Offline`, offline banner, `Stok sementara 19`, local receipt `SALINAN LOKAL — BELUM TERSINKRON` with `LOKAL-…` number |
| Auto-sync | **PASS** — reconnect turned the local receipt into `INV/2026/000006`; server PAID once, no duplicate |
| Stock conflict and override | **PASS** — server stock forced to 0; offline sale surfaced `Stok tidak mencukupi: lokal 1, server 0`; `Setujui dengan override` + reason produced `INV/2026/000007` and ledger `SALE_DECREMENT 0→-1 override=true` |
| Stok list | **PASS (tap-through)** — `Stok server`, 19 then 20 after the synthetic restore. The `Ketuk untuk penyesuaian stok` row opens an `Alert` that explains adjustment is web-only and append-only; the row label itself does not state that reason. The zero-stock tile rendered `Stok habis`, but its programmatic disabled state and tap behavior were **NOT VERIFIED** |
| Pelanggan / Kendaraan | **PASS** — masked phone `0812••••7890`, `Tidak ditemukan` search state, vehicle list `B1234XYZ`, history 4 visits / Rp 1.332.000 |
| Customer/vehicle pickers | **PASS** — masked customer row, `Gunakan pelanggan umum`, vehicle row `B1234XYZ`, selected customer/vehicle carried into the sale |
| Outlet switch | **NOT EXERCISED** — the staff snapshot contains one outlet, so `OutletSwitcher` renders nothing; the pilot stopped at D5 before adding a second synthetic outlet |
| Pending sync queue | **PASS** — empty after auto-sync; conflict row resolved explicitly |
| Empty/error/print-failure states | **PARTIAL / NOT VERIFIED** — customer-search empty and offline banner render; no network/catalog error screen and no print-failure state were exercised, so those states remain `NOT VERIFIED` |

**Font-scale check (main flow matrix ran at the device value `0.85`; the 1.0 and 1.15 passes cover only Beranda, Jual, and payment)**

| `font_scale` | Result |
| --- | --- |
| `0.85` | Current device value and restored after the run; whether the OEM default is 0.85 is **NOT VERIFIED** |
| `1.0` | **PASS** — Beranda, Jual, and payment rendered without clipping; payment showed all four key rows, `Hapus semua`, and the pinned action bar at 360 × 820 dp. Pesanan was not opened at 1.0 |
| `1.15` | **FAIL (defect D5)** — on the payment screen the 4th keypad row (`000`/`0`/backspace) sits below the fold at rest, its cards are cut at the viewport edge, and `Hapus semua` is off-screen; no scroll cue is visible. The pinned bar does not overlap the `0` key (bar y=2256, key bottom y=2217); reachability after a swipe is **NOT VERIFIED**. Beranda and Jual were readable at 1.15. Payment captures at 1.15 are retained in the seller-workstation evidence bundle outside the repository (not shipped) |

**Defect D5 (recorded, not patched)**

- **Surface:** payment screen at `font_scale 1.15`, 360 × 820 dp.
- **Repro:** unlock → Jual → add `BRK-001` → cart sheet → `Lanjut bayar` → observe the bottom keypad row and `Hapus semua` against the pinned `Batal` / `Masukkan jumlah` bar.
- **Expected:** no control is half-cut at rest. If 1.15 forces scrolling, the cut must fall between rows, a scroll cue must be visible, and the pinned bar must occlude nothing (DESIGN keypad-fit rule).
- **Observed:** at rest the 4th keypad row (`000`/`0`/backspace) sits below the fold and its cards are cut at the viewport edge; `Hapus semua` is off-screen. The pinned bar starts at y=2256 and the `0` key bounds end at y=2217, so the bar itself does not overlap the key — the loss is the scroll viewport height. A swipe was not performed, so whether the row can be brought fully above the bar is **NOT VERIFIED**.
- **Severity:** high for large-text users; the brief treats a surface that is not fully visible at the supported setting as a defect, so the font-scale leg is not a pass. A separate sensitive fix brief has been created (`.brief/fix-d5-payment-font-scale.md`); no code was changed here.

**Recorded visual observations (not patched, not counted as verified)**

- **Jual grid:** with the one seeded product the tile stretches to the full row (`flexBasis: 48%` plus `flexGrow: 1`), while the design contract calls for a 2-column phone grid. Multi-item and odd-count density were not available to test; this needs a designer ruling or a separate fix brief.
- **Pesanan status chip:** server-order rows render the status chip across the row width, while local rows render it compact. Same screen, two presentations; recorded for design disposition.
- **`Simpan PDF` filename:** the PDF share sheet offered a UUID `.pdf` name rather than the order number; minor, recorded for a separate fix brief.
- **Login with the IME open:** the fresh-login capture showed the primary action near/below the keyboard; the flow completed after dismissing the keyboard. Whether `Masuk` is reachable without dismissing the IME is **NOT VERIFIED**.

**D1–D4 remain intact:** the order-list/detail/refresh row persistence (D1), the 360 dp payment layout and pinned apply action (D2), the Beranda action count matching the rendered row (D3), and the add-to-cart announcement matching the taxed cart bar (D4) were all re-observed in this run.

**Web evidence (Chromium, Playwright + axe)**

- `npx playwright test tests/e2e/web-parity.spec.ts tests/e2e/a11y.spec.ts tests/e2e/meja-responsive.spec.ts --project=chromium` (run from `apps/web`) → **7 passed in 1.4 m**.
- The named command gives **76 axe analyses**: **60** at the five widths (`web-parity`: (login + 11 modules) × 5) and **16** at Playwright's default 1280 × 720 (`a11y`: login + 15 back-office routes). **0 violations.**
- A transient Playwright/axe script, run from `apps/web` after the named suite and deleted afterwards (no repository file left), added **20** analyses: `/orders/new`, `/orders/:id`, `/reports?report=payment-mix`, `/reports?report=end-of-day` at 320/390/768/1024/1440, **0 violations**. The JSON artifact is retained in the seller-workstation evidence bundle.
- Total axe analyses: **96** (80 across the five widths + 16 at 1280 × 720). Page-level horizontal overflow checks: **90** (web-parity 60 + meja-responsive 10 + supplemental 20), **0** nonzero. Target-size checks stayed at the existing 44 px web floor (60 checks).
- This is web evidence; it is **not** mobile-tablet evidence.

**Mobile tablet disposition**

**`NOT VERIFIED` / buyer acceptance.** **Founder decision 2026-12-01:** tablet is accepted as `NOT VERIFIED` / buyer acceptance and is not a release gate. No physical tablet was available and no emulator or resolution change was used. Unverified surfaces: tablet rail and two-pane Jual layout at ≥768 dp, tablet touch ergonomics, tablet font scaling, orientation behavior. The implementation was not disabled or altered. If the founder later makes tablet a hard release gate, this task stops and a separate tablet pilot or phone-layout fallback brief is required; it is not silently waived as a pass.

**Excluded by founder decision:** TalkBack and 80 mm printing remain **NOT VERIFIED**; no accessibility sign-off or 80 mm claim is made.

**Harness notes:** one dev-only LogBox warning (`Linking did not produce an initial navigation state`) appeared after `pm clear` and was dismissed; the flow continued and no product error was observed. Rapid ADB taps on the lock keypad remained under-registered; taps spaced ≥1.1 s worked. Neither is counted as a product defect.

**Gate verdicts:** `qa-engineer` initially **BLOCKED** on count attribution, the unattributed supplemental set, and missing empty/error/loading coverage; corrections were applied. `designer` initially **BLOCKED** on the Stok wording, missing loading/empty-payment/zero-stock evidence, font-scale bounds, and the D5 expected clause; corrections were applied. `tech-writer` **PASS** after two optional nits; `security-reviewer` **PASS** with no PII/credential findings; `completion-auditor` **`complete`** with no blocking omissions. The separate D5 fix brief is a founder/Main action: `.brief/` is outside this task's owned paths, so it was not created here.

**NOT VERIFIED:** physical 58 mm paper, TalkBack, 80 mm, tablet layout, Mechanic four-tab variant, logout, outlet switch, iOS, dark mode, 12-digit/60-character device fixtures, multi-item Jual grid density, zero-stock tile disabled/tap state, loading skeletons, empty payment/cart, network/catalog error and print-failure states, login action reachability with the IME open, payment scroll reachability at 1.15, every surface other than Beranda/Jual/payment at 1.0 and 1.15 (Pesanan, Stok, Pelanggan, Kendaraan, pickers, receipt, sync queue), and release-APK behavior (the pilot used a debug build with the JS bundle from Metro).

---

### 7.48 D5 payment font-scale fix — Infinix X6882 (2026-12-01, worktree `fix-meja-d5-payment-fontscale`)

**Task class:** `sensitive` (payment surface, money display, large-text accessibility). Brief `.brief/fix-d5-payment-font-scale.md`. Production change is limited to `apps/mobile/app/jual/bayar.tsx`; one regression test under `apps/mobile/tests/` and this documentation. No money formula, API, contract, schema/migration, auth/RBAC, stock, printer transport, web, P6/P7, dependency, CI, hook, Compose, ADR/PRD/decision-policy/work-package, or brief change.

**Root cause and fix**

| Observation | Cause | Fix |
| --- | --- | --- |
| At `font_scale 1.15` the fourth keypad row was cut and `Hapus semua` sat below the fold; Transfer/QRIS (reference field) and a partial tender pushed them further down | The three quick-amount chips grew with the OS text scale and wrapped to two rows, and the single payment scroll had no resting cue; any extra state content pushed the fixed-height keypad below the viewport | Above `font_scale 1.0` the keypad and `Hapus semua` are pinned above the action bar, while the tender/method/reference/quick-amount details get their own scroll region with a visible “Geser detail pembayaran…” cue when it overflows. The quick amounts render as three equal fitted columns (4 dp gap, 8 dp side padding) so they stay on one row. The 56 dp keys, 56 dp method control, 48 dp quick targets, dark hero (12 dp padding, 4 dp gap), disabled reasons, and pinned action bar are unchanged; `font_scale ≤ 1.0` keeps the approved single-scroll body |

While digits are being entered the hero still previews the typed tender; after applying, it reports the applied received/change. In pinned mode the detail region may show a partially visible next control at rest (with the cue); the keypad and `Hapus semua` are never partially cut or occluded. The cue clears when the details fit again (the unshrunk viewport is the reference), and a warning raises the detail region back to the top.

**Regression test (fails before, passes after)**

`apps/mobile/tests/payment-font-scale-115.test.tsx` renders the screen at 360 × 820 dp with `Dimensions.fontScale = 1.15` and asserts the pinned keypad (`payment-keypad`), the compact detail region (`padding 4`, `gap 4`), all 12 keypad labels including backspace, 56 dp keys, 48 dp `Hapus semua`, the 56 dp method control, all three equal quick columns (8 dp padding, `flex: 1`, one fitted line) and their 4 dp gap, the visible overflow cue when simulated, the Transfer state keeping the keypad mounted, and the tender → apply → `Bayar` sequence. At `fontScale = 1.0` it asserts the approved single-scroll body (8/8/8), natural quick-amount widths, and no pinned keypad.

- Before the fix: the first three-test version failed `Expected: 0, Received: 8` (1 failed / 2 passed); the final six-test version on the pre-fix tree fails 4 tests (`Unable to find testID: payment-details` ×3, `payment-keypad` ×1) and passes 2.
- After the final fix: **6 passed**; the full mobile suite is **35 suites, 239 tests passed**.
- `npm run typecheck --workspace @workshop-pos/mobile` and `npm run lint --workspace @workshop-pos/mobile` passed after the final edit.

**Frozen-candidate gate:** `env -u NODE_ENV bash scripts/check.sh` — **PASS**, exit 0, 541.20 s, final line `All gates passed.` The local gitignored `.env` exports `NODE_ENV=development`; unsetting it for the gate lets Next set production for the build and Jest set test for the suites, without changing the gate or web config. License report 1,779 locked packages (runtime 665, dev 922, optional 192), `PASS: no disallowed runtime licenses`; typecheck and lint clean across seven workspaces; unit **741** (mobile 239, web 141, auth 208, contracts 79, core 57, db 11, design-tokens 6); integration **335** (web 207, auth 50, db 78); Playwright Chromium **95 passed**; Next.js production build compiled, TypeScript finished, and 2/2 static pages generated. `scripts/ci-local.sh` is not present in this tree, and no CI-relevant path changed, so it was not run.

**Real-device evidence (Infinix X6882, Android 14, 1080 × 2460 px at 480 dpi = 360 × 820 dp; `adb devices` state `device`; no emulator, no resolution spoofing)**

| State / `font_scale` | Observed |
| --- | --- |
| Default, `1.15` | **PASS** — quick amounts are three equal columns on one row (48–368, 380–700, 712–1032 px); the pinned keypad shows all four rows (1293–2037 px) and `Hapus semua` at 2061–2205 px (full 48 dp); the action-bar box starts at 2220 px (5 dp clearance), so nothing is occluded; no cue is needed because the detail region fits |
| Transfer, `1.15` | **PASS** — the reference field appears in the scrollable details; the cue “Geser detail pembayaran untuk metode dan nominal.” renders at 1226–1293 px; the keypad (1293–2037 px) and `Hapus semua` (2061–2205 px) stay fully visible. Switching back to Tunai clears the cue and restores the fitted details |
| Partial tender (Rp 50.000 of Rp 277.500), `1.15` | **PASS** — remaining shows `Rp 227.500`, the applied tender row and cue render, and the keypad plus `Hapus semua` stay fully visible (same 1293–2037 / 2061–2205 px); swiping the detail region exposes `Uang pas`, applying it shows `Diterima Rp 277.500` / `Kembalian Rp 0`, the settled notice, and an enabled `Bayar Rp 277.500` |
| Default, `1.0` | **PASS** — unchanged natural-width quick amounts, last key row 1875–2043 px, `Hapus semua` 2067–2211 px (3 dp above the action-bar box at 2220 px) |
| Default, `0.85` | **PASS** — natural-width quick amounts, last key row 1823–1991 px, `Hapus semua` 2015–2159 px; the device was restored to this value afterwards (`settings get system font_scale` → `0.85`) |

The dev-only LogBox warning (`Linking did not produce an initial navigation state`) appeared once after `pm clear` and was dismissed; no product error was observed. `pm clear` was used only to reach a clean login/PIN flow on the disposable dev database; no device-local sales existed beforehand. Captures stayed outside the repository.

**Review verdicts:** `designer` **PASS WITH MINORS** (scope/geometry wording and test coverage folded into the repair); `reviewer` initially **BLOCKED** on the Transfer/QRIS and partial-tender states, and the pinned-keypad repair cleared that blocker in focused re-review; `security-reviewer` **PASS WITH MINORS** (Android font-floor wording and gate bookkeeping); `completion-auditor` **COMPLETE WITH RECORDED RESIDUALS**, and the post-audit advisory delta (keypad clearance, cue clearance, warning scroll-to-top, test/comment updates) was accepted in focused re-audit. The frozen-candidate gate is recorded above.

**NOT VERIFIED:** TalkBack, 80 mm printing, tablet, iOS, dark mode, font scales above 1.15, 360 × 800/640-class windows, hero display of ≥ Rp 10 juta / 12-digit amounts at large text (pre-existing `Money fit` behaviour), inline error and vehicle-required notices at 1.15, other phone surfaces at 1.15, and physical printer behavior. No push, deploy, production/staging access, or brief deletion was performed.

**Residual risks:** (1) the detail region can show a partially visible next control at rest at 1.15; the cue is visible and the region scrolls, while the keypad/`Hapus semua` remain pinned — the founder chose this tradeoff on 2026-12-01; (2) `minimumFontScale` is iOS-only in RN 0.88, so Android shrinks quick-amount text to fit instead of holding an 80% floor, and scales above 1.15 are not verified; (3) the pre-existing hero fit for very large tenders is unresolved and out of this brief; (4) in pinned mode the keypad sits 5 dp above the action-bar box.

---

## 8. Approved kickoff decisions

Recorded 2026-11-26 from the product owner. These close the corresponding open questions for implementation; they do not replace legal or tax counsel.

| Topic | Decision | Consequence |
|---|---|---|
| Template treatment | **Clean-room only.** No Ecme source, demo asset, or brand asset is included. Web UI starts from **shadcn/ui (MIT)** components copied into the repo and styled with project tokens | UI follows the documented visual language; no Envato transfer is required |
| Web UI basis | **shadcn/ui (MIT)** + Radix + Tailwind, restyled to the Ecme-inspired tokens | Fast shell without a commercial-template licence; buyer owns the copied component source |
| Buyer model | **Single workshop**, internal use | No multi-tenant SaaS build; one installation serves one business |
| Hosting | **Buyer-operated VPS with Docker Compose** | Buyer owns the database and backups; no vendor processor by default |
| Stack | **Next.js + Expo/React Native + PostgreSQL** | Follow ADR-0001; no Laravel/Flutter rewrite |
| Printer | **Generic ESC/POS now, with pilot**: project-owned Bluetooth SPP transport for 58/80 mm, no Epson SDK; PDF/share fallback | Epson SDK remains `REVIEW` and uninstalled; multi-brand hardware printing is piloted by the buyer (founder decision 2026-11-28) |
| Retention | **10 years, anonymize personal fields on deletion request** | Preserve financial/audit records; counsel still confirms duration |
| Branding | **“Workshop POS” placeholder** until the buyer supplies name/logo | No invented brand assets |
| MVP priority P1 scope | **Include audited pre-`PAID` payment correction and cycle count** | FR-048 and FR-056 are MVP; QA must map them to their stories. This is the MVP-priority label, not the multi-outlet P1 schema phase (`DEC-0025`) |

**Still open before production:** Epson SDK redistribution terms, tax rounding confirmation, privacy notice and retention counsel, and the buyer's support/warranty contract.

## 9. Next actions

1. Obtain buyer counsel review for the privacy notice, retention duration, tax rounding, and any future Epson SDK integration; record the signed outcomes.
2. D-13–D-17 are resolved (2026-11-29). No backfill is required because no real data exists; implementation may reset/reseed the development database. If a non-empty dataset appears, the M1 contingency applies and the founder designates a legacy outlet before the run.
3. Implement multi-outlet independent data as P1–P7 (ADR-0002 §9; `DEC-0025`), one brief per phase. P1 (schema/constraints) is implemented (§7.29); P2 reset/reseeded the disposable development database (§7.30); P3 (service read/write scoping and denial matrix) is implemented on `feat/p3-outlet-scope` (§7.31), and its active-outlet session re-pin residual is closed on `fix/auth-no-active-outlet-repin` (§7.32). P4 (web active-outlet UI and page scope) is implemented on `feat/p4-web-outlet-ui` (§7.33); P5 (mobile outlet switch and cache isolation) is implemented on `feat/p5-mobile-outlet-cache` (§7.34); P6 (manual transfer) is implemented on `feat/p6-stock-transfer` (§7.35); P7 (per-outlet reports/exports) is implemented on `feat-p7-outlet-reports` (§7.36). Multi-outlet P1–P7 is complete on this branch pending merge.
4. WP1–WP9 are merged to `main` (WP9 PR #10, `98b17e0`); FR-071 branding wiring is merged as PR #11 (`a7dab6e`); no merge action remains.
5. The buyer must run the hardware pilot on a real Android device and its 58/80 mm printers, repeat TalkBack/touch-target checks, re-measure production-sized RTO, exercise an off-host restore, and attach a monitoring/alert route. No emulator result is accepted.
6. The buyer must repeat the checklist on a clean host and complete the account/domain/credential transfer, signed manifest, and tag. Those items are deliberately not marked complete here.
7. P0 web Meja parity is implemented on `feat/meja-v6-web-parity` (§7.41) and the unused WP3 CSS block/`--auth-*` aliases are already removed (§7.42). Mobile legacy-screen Meja parity is implemented on `feat/meja-mobile-legacy` (§7.43). The Meja v6 real-device pilot ran on 2026-12-01 (§7.44) and found blocking defects **D1** (an opened order detail removed that order from the cached Pesanan list and Beranda summary) and **D2** (payment keypad/apply control clipped at 360 dp), plus recorded defects D3/D4. The combined sensitive fix task is implemented and re-checked on the Infinix X6882 at 360 × 820 dp (§7.45): D1–D4 pass their regression tests and the device legs; physical 58 mm paper, TalkBack, 80 mm, and tablet remain **NOT VERIFIED**; font scale 1.15 now fails **D5** (§7.47). The remaining mobile order-detail/customer parity gap from §7.44 is closed on `fix/meja-order-customer-parity` (§7.46); the pilot as a whole is still **not a pass** until the physical 58 mm/TalkBack/80 mm/tablet surfaces are verified and font scale passes at supported settings.

---

## 10. Design phase — cross-platform POS redesign (2026-11-30)

**Phase status:** Design/prototype delivered; direction and shell approved by the founder on 2026-11-30. **Implementation landed 2026-12-01 — see §7.39 for the delivered screens and §7.40 for the frozen gate.** The paragraphs below describe the design phase and are retained as history. **No application code, theme code, dependency, schema, API, test, CI, or production change was made.** The current product remains exactly as merged; the proposal is documentation and a static prototype.

### 10.1 Artifacts

| Artifact | Purpose | Status |
|---|---|---|
| `docs/ui/research/cross-platform-pos-redesign-2026-11-30.md` | Current-state audit (mobile + web), heuristic findings, Square/Loyverse/Toast/Shopify teardown with public sources, observation/interpretation labels | Delivered; heuristic review only, no user sessions |
| `docs/ui/cross-platform-redesign.md` | Meja direction, token proposal, flow maps, screen specs, parity matrix, responsive rules, handoff | Delivered; direction/shell approved 2026-11-30 |
| `docs/adr/0003-mobile-component-framework.md` | React Native Reusables/NativeWind, gluestack-ui, Tamagui, owned primitives, Lucide vs native icons, `@expo/ui`; license/Expo 58/RN 0.88/accessibility/bundle tradeoffs | Proposed; no dependency installed |
| `docs/ui/prototype/` | Static high-fidelity screens at phone/tablet/web widths, states, light/dark, verification script and captures | Delivered; static mock only |
| `docs/ui/DESIGN.md` Appendix A | Approved delta to the canonical system for implementation | Delta note added |
| `docs/ui/state-matrix.md` §7 | States/copy for the approved sale, cart, payment, receipt, orders/conflict, stock, and web records | Delta added; implementation pending |

### 10.2 Evidence

| Check | Result |
|---|---|
| Current-state audit | Source-verified against `apps/mobile`, `apps/web`, `DESIGN.md`, `state-matrix.md`, `tokens.json`; prior Infinix/Chromium evidence quoted from this page. No new device/current-product capture. |
| Competitor teardown | Square, Loyverse, Toast, Shopify public help centers/docs, accessed 2026-11-30; two public screenshots viewed for density only. No asset, logo, screenshot, or copy copied. |
| Prototype width coverage | 59 configurations: phone 360/390/412, tablet 600/768/1024 (portrait/landscape rules), web 320/390/768/1024/1440. |
| Prototype overflow/targets/errors | `node docs/ui/prototype/verify.mjs`: **cases=59, flagged=0**; 0 console/page errors; `scrollWidth == innerWidth` on every case; 0 visible measured targets below 48×48 on phone/tablet and 44×44 on web. |
| Prototype contrast | Light minimum 5.55:1; dark minimum 5.76:1; primary button 6.1:1 light / 10.79:1 dark. See `docs/ui/prototype/shots/contrast.json`. |
| Dark mode | Jual phone, Pesanan phone, Transaksi web, and Struk phone captured; receipt paper stays white. |
| Gates | **designer PASS** after fixing 7 defects (shelf clipping, chart encoding, 3:1 control boundaries, search focus/hit area, login-mark contrast, duplicate primary/void/nav drift, loading/error evidence); axe on the login screen reported 0 violations. **ux-researcher PASS** after 4 evidence corrections (48 dp floor, 56 dp product rows, 48 dp sync chip, STATUS §7.18/§7.19). **cto-architect PASS** for ADR-0003; supply-chain, Tamagui timeline, and `@expo/ui` platform notes addressed. **tech-writer PASS**; token-name, tablet-parity, width-evidence, README, and wording nits fixed. No code reviewer/security gate; no `scripts/check.sh` in this phase. |
| Residual design notes | The 1024-portrait tablet cart layout has a large empty band (accepted; data is short). Tab/radio arrow-key behavior and focus trapping are production implementation, not emulated in the static mock. The 360×800 payment body scrolls 28 px but the last key row is 11 px above the action bar; no key is covered. |
| Scope | Docs/prototype only. No `apps/**`, `packages/**`, dependency, schema, migration, API, test, CI, hook, Compose, PRD, decision-policy, work-package, or brief/session scratch files. No push/deploy/production access. No real PII or credentials. |

### 10.3 NOT VERIFIED

- **TalkBack / screen reader:** excluded by explicit founder decision; no session run, no accessibility sign-off.
- **80 mm printing/preview:** excluded; no hardware and no claim. The prototype receipt is a 32-column static mock.
- **Real-device render of the prototype:** no Android device connected in this session; prototype verification is Chromium only.
- **Real usability testing:** no users; the research is a heuristic/design review with a stated sample limit.
- **Implementation:** the Meja screens, tokens, component stack, and web responsive layout are **not implemented**. ADR-0003 records a proposed stack, not an installed dependency.

### 10.4 Next gate

1. **Answered 2026-11-30:** the founder approved Direction B (Meja), **five tabs with a center Jual action + Beranda**, phone cart bar/sheet, tablet cards/cart at ≥768, web sidebar 248, and the ADR-0003 **spike-first** path.
2. The implementation brief starts with the ADR-0003 **one-day spike** (NativeWind + React Native Reusables + `@rn-primitives/dialog`/`tabs` on Expo 58/RN 0.88, token mapping, dark/font, bundle/typecheck, license-inventory update) before any screen migration. If the spike fails, fall back to Option B.
3. Then implement in the phases in `docs/ui/cross-platform-redesign.md` §9.2, with real-device smoke and `scripts/check.sh` once on the frozen candidate.
4. Do not implement production code from this design phase without a new implementation brief.

### 10.5 Revision v2 — founder feedback (2026-11-30)

**Founder feedback:** the first static prototype was **too flat**. The requested layout: on tablet, product/service cards on the left and the cart on the right; on phone, product/service cards first, then a button that opens the cart in a bottom sheet (or equivalent). The founder also asked whether the research covered current POS UI/UX.

**Research answer:** yes. The teardown in `docs/ui/research/cross-platform-pos-redesign-2026-11-30.md` covers Square (item grid, category tiles, search, saved carts), Loyverse (photo tile sales screen, persistent ticket, offline “Unsynced”), Toast (two-pane check + menu, sticky Pay, offline banner), and Shopify POS (smart grid, product search, cart editing, offline checkout), with public sources and two public screenshots viewed for density only. The v1 prototype under-used that evidence by choosing a ruled shelf; v2 restores the product tile/two-pane pattern and keeps the anti-card-soup rule limited to product tiles + one cart panel.

**v2 changes:** product/service **card grid** (2 columns on phone, 2 at tablet, 3 at ≥1200); **phone cart bar** (68 dp) opening a **bottom sheet** (max 82%) with editable lines, totals, “Lanjut bayar”, “Lihat rincian”; **tablet ≥768** left product cards / right **cart panel** (340 dp) with context, 48 dp steppers, totals, Pay; functional elevation (`elevation.1` product tiles, `elevation.2` cart panel, `elevation.3` sheet); removed the ruled shelf and ticket dock. At 600–767 the two panes would squeeze the cards, so that compact tablet keeps rail + product grid + cart bar/sheet.

**v4 evidence:** 59 configurations, 0 console/page errors, 0 page-level horizontal overflow, 0 phone/tablet targets below 48×48 dp and 0 web targets below 44×44 px; 63 unique PNGs (11 contrast captures, 7 overlap); contrast minima 4.84:1 light (disabled cart-bar caption; other text ≥5.55:1) and 5.76:1 dark; primary 6.1/10.79. `jual-sheet` at 360/390 and tablet 600/768/1024 orientations are captured. See `docs/ui/prototype/VERIFICATION.md`.

**v4 navigation decision (2026-11-30):** founder requested **five tabs with Jual in the center** and a **Beranda** page for the menus that do not fit, plus the tablet rail carrying all menus. The prototype now has Beranda, Pesanan, Jual (center, 56 dp), Stok, Lainnya; the 5-tab bar is 72 dp; the tablet rail lists all 12 destinations; Beranda shows summary + action list + 2-column menu grid (hidden at ≥600 because the rail carries the menus). Screenshots regenerated at 59 configurations/63 PNGs. The v3 3-tab shell is superseded by this 5-tab decision; the sale/cart layout from v2 is unchanged. **v4 gates:** design reviewer PASS (5-tab/Beranda, 600 summary, center-active ring); ux-researcher PASS (research addendum, 59/63 evidence); tech-writer final consistency check pending.

**Founder approval (2026-11-30):** v6 dark structural frame, 1-column summary below 480, and the mobile + web implementation brief at `docs/ui/prototype/IMPLEMENTATION-BRIEF.md`. No production code, dependency install, schema, API, test, CI, or production change in this phase.

**v6 long-content fix (2026-11-30):** the v6 gate initially failed the state-matrix 12-digit case; payment value is nowrap/clamped and all summary strips are 2×2 below 1200 and 1-column below 480. Measured 12-digit payment at 360/390 clears the action bar (17/70 px), web ops at 320/768/1024 and Beranda/report summaries do not clip. DesignV6Gate PASS after the 12-digit fix and normative doc alignment.

**v6 transaction identity (2026-11-30):** payment now has the job strip (plate/customer/vehicle) and a dark amount hero (received clamp(28px, 8.5vw, 34px): 30.6 at 360, 33.15 at 390; 20 px change); receipt has a dark summary band (total, change, method, time, plate) above the paper; web Transaksi has an operational strip (today, unpaid, review, average) and a dark header only on the orders table. Evidence regenerated: 59 configurations, 63 PNGs, 11 contrast captures, 0 flagged; contrast min 4.84:1 light (disabled caption), 5.76:1 dark. **v6 visual review:** PASS after the 12-digit fix and doc alignment; the 1-column summary below 480 is the recorded 12-digit-safe density tradeoff.

**v5 visual layer (2026-11-30, proposal pending founder approval):** the founder still saw the UI as flat/default. Root causes: near-white canvas and sheets, 1 px gray borders, ~6% shadows, 13–14 px type, and teal only on small buttons. v5 adds a deep petrol structural frame (`#0B3B37`) on the phone header, tablet rail, and web sidebar; a darker paper canvas (`#EDEFE9`); a job strip with a mono plate block; a dark phone cart bar and dark cart total; two-layer product-tile shadows; product name 14/18, price 15/20, cart total 22/28, page title 28/36; and a dark Beranda hero cell. Evidence regenerated: 59 configurations, 63 PNGs, 11 contrast captures, 0 flagged; contrast minima 4.84:1 light (disabled cart-bar caption; other text ≥5.55:1) / 5.76:1 dark. The shell and sale/cart layout are unchanged. The **light frame** remains available in the prototype toolbar (`Frame → Terang`, `?frame=light`) as the approved pre-v5 baseline; the dark frame needs founder approval. **v5 visual review:** focused designer PASS after fixing the disabled-cart caption (4.84:1), dark-frame focus ring (`#8FE3D6`, 8.33:1), dark tile highlight token, and 12 px job-strip labels.

**v2 gates:** **designer PASS** after fixing 7 delivery defects (offline tile wrap, disabled cart bar/no crisp Rp 0 on error, dead 0-item Kosongkan, false web-form warning, real `elevation.3` sheet + Appendix A row, named type roles, 10/10 per-line cart ARIA). **ux-researcher PASS** after 6 evidence fixes (elevation token names, v2 falsifiers, two-pane source attribution, pinned-total/Pay wording, 59/63/8 counts, R9 wording). **tech-writer PASS** after the last stale `till` wording and the reachability-check rename were fixed. `cto-architect` ADR-0003 is unchanged by the layout, so its prior PASS stands.

**v2 NOT VERIFIED:** unchanged — TalkBack, 80 mm, real-device prototype render, real usability, production. No app code/dependency/schema/API/test/CI change.
