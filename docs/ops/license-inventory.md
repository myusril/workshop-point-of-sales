# License Inventory — Workshop POS

| Field | Value |
|---|---|
| Status | WP9 asset inventory (8 unDraw SVGs, web + mobile); re-audit at every release and before handover |
| Date | 2026-12-08 |
| Policy | Permissive-only application dependencies; zero GPL/AGPL/SSPL/commercial runtime assets |
| Related | [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), [ADR-0001](../adr/0001-stack-and-architecture.md) |

## 1. Policy

**Allowed application licenses:** MIT, MIT-0, Apache-2.0, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0, SIL OFL-1.1, PostgreSQL License, Zlib. Zlib is required by `pako` (`MIT AND Zlib`), a transitive of ExcelJS `jszip`; both alternatives are permissive. The expansion beyond the original examples is recorded in [ADR-0002](../adr/0002-mobile-stack-pins-and-permissive-license-allowlist.md) and is provisional pending Founder ratification.

**Forbidden application licenses:** GPL-2.0/3.0, AGPL-3.0, SSPL, Commons Clause, Business Source License (BSL), Elastic License, Server Side Public License, and any commercial runtime asset that requires a paid license or telemetry.

**Rules.**

1. Every direct dependency must be on the allowlist before it is added.
2. Transitive dependencies are audited from the lockfile at release; a forbidden transitive license blocks the release.
3. Assets (illustrations, fonts, icons) are vendored and recorded separately. No external CDN at runtime.
4. No runtime third-party service, analytics, error tracking, feature flag, or AI/LLM processor.
5. A license exception outside the list above requires written Founder/Buyer approval and a new ADR. The WP1 expansion is recorded in ADR-0002 and is provisional pending Founder ratification; it is not a blanket approval for future exceptions.
6. The container base OS is a separate aggregate work, not linked application code. Its own licenses apply; see §7.
7. Host tooling that is not distributed (git, npm CLI, Docker Engine) is outside this inventory.
8. SPDX `OR` expressions pass when at least one alternative is allowed; `AND` requires every part. Dual-licensed packages such as `(BSD-3-Clause OR GPL-2.0)` are used under the permissive alternative; GPL/AGPL/SSPL-only packages fail the audit.

## 2. Web runtime dependencies

Distribution: `Bundled` means installed and shipped in WP1; `Planned` means not installed yet and added in the named work package. The workspace `package.json` files are the source of truth for the installed set.

| Package | Version | License | Use | Distribution |
|---|---|---|---|---|
| `next` | 16.5.0 | MIT | Web framework, server, routing | Bundled |
| `react` | 19.3.1 | MIT | UI runtime | Bundled |
| `react-dom` | 19.3.1 | MIT | Web renderer | Bundled |
| `tailwindcss` | 4.3.5 | MIT | Styling; generated CSS | Bundled |
| `radix-ui` | 1.8.3 | MIT | Unified Radix primitives imported by the vendored official shadcn `new-york-v4` source (dialog, select, dropdown-menu, tabs, popover, alert-dialog, tooltip, separator, avatar, checkbox, slot, label) | Bundled |
| `lucide-react` | 1.88.0 | ISC | Icons | Bundled |
| `class-variance-authority` | 0.7.1 | Apache-2.0 | Variant styling | Bundled |
| `clsx` | 2.1.1 | MIT | Class composition | Bundled |
| `tailwind-merge` | 3.7.3 | MIT | Class conflict resolution | Bundled |
| `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 | Self-hosted Inter font | Bundled |
| `next-themes` | 0.4.6 | MIT | Light/dark theme (planned; WP1 uses a local toggle) | Planned |
| `sonner` | 2.0.8 | MIT | Toasts (planned) | Planned |
| `cmdk` | 1.1.1 | MIT | Official shadcn `command` component used by the customer/vehicle picker | Bundled |
| `tw-animate-css` | 1.4.0 | MIT | Build-time CSS utilities (`animate-in`, `fade-in-0`, `zoom-in-95`, `slide-in-from-*`) used by vendored shadcn source; no JS runtime | Bundled (build-only CSS) |
| `vaul` | 1.1.2 | MIT | Drawer primitive (planned) | Planned |
| `react-day-picker` | 10.0.2 | MIT | Date picker (planned) | Planned |
| `embla-carousel-react` | 8.6.0 | MIT | Carousel primitive (planned) | Planned |
| `input-otp` | 1.5.0 | MIT | OTP input (planned) | Planned |
| `recharts` | 3.11.3 | MIT | Charts (planned WP5) | Planned |
| `@tanstack/react-query` | pinned | MIT | Client data fetching (planned) | Planned |
| `@tanstack/react-table` | pinned | MIT | Data tables (planned) | Planned |
| `react-hook-form` | pinned | MIT | Forms (planned for web) | Planned |
| `@hookform/resolvers` | 7.0.12 | MIT | Zod form resolver (planned for web) | Planned |
| `zod` | 4.6.7 | MIT | Validation and contracts | Bundled |
| `date-fns` | pinned | MIT | Date formatting/arithmetic (planned) | Planned |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | SQL ORM | Bundled |
| `pg` | 8.23.1 | MIT | PostgreSQL driver | Bundled |
| `better-auth` | 1.7.29 | MIT | Authentication | Bundled |
| `@react-pdf/renderer` | 4.9.2 | MIT | Invoice PDF generation (WP3) | Bundled |
| `exceljs` | 4.4.0 | MIT | `.xlsx` template, preview, and error report (WP2) | Bundled |
| `pino` | 10.4.0 | MIT | Structured JSON logging | Bundled |

## 3. Mobile runtime dependencies

| Package | Version | License | Use | Distribution |
|---|---|---|---|---|
| `expo` | 58.1.1 | MIT | React Native toolchain/runtime | Bundled |
| `expo-router` | 58.0.34 | MIT | File-based navigation | Bundled |
| `react-native` | pinned by Expo SDK 58 | MIT | Native runtime | Bundled |
| `@gluestack-ui/core` | 5.0.16 | MIT | Universal component primitives | Bundled |
| `@gluestack-ui/config` | 1.1.20 | ISC | Default theme/config (planned; app uses core/utils) | Planned |
| `@gluestack-ui/utils` | 5.0.6 | MIT | Hooks/utilities | Bundled |
| `nativewind` | 5.0.0-rc.2 | MIT | Tailwind styling for React Native; pinned RC required by gluestack-ui v5 | Bundled |
| `react-native-css` | 4.0.0-rc.1 | MIT | NativeWind 5 CSS compiler/runtime | Bundled |
| `tailwindcss` | 4.1.18 | MIT | Mobile styling | Bundled |
| `lucide-react-native` | 1.88.0 | ISC | Icons | Bundled |
| `react-native-bluetooth-classic` | 1.73.0-rc.17 | MIT | WP6 transport spike (removed after G0 AGP 9 `BuildConfig` failure); replaced by the in-repo Kotlin RFCOMM module | Not distributed |
| `@tanstack/react-query` | 5.108.6 | MIT | Mobile server-state cache | Bundled |
| `expo-crypto` | 58.0.9 | MIT | Idempotency-key UUIDs | Bundled |
| `expo-secure-store` | 58.0.3 | MIT | Secure token storage | Bundled |
| `expo-sharing` | 58.0.24 | MIT | Share the server A4 PDF through the OS sheet | Bundled |
| `expo-file-system` | 58.0.16 | MIT | Download the server A4 PDF to cache | Bundled |
| `expo-font` | pinned | MIT | Font loading (planned) | Planned |
| `expo-splash-screen` | pinned | MIT | Splash screen | Bundled |
| `expo-status-bar` | pinned | MIT | Status bar | Bundled |
| `expo-constants` | pinned | MIT | Runtime config | Bundled |
| `expo-linking` | pinned | MIT | Deep links | Bundled |
| `expo-system-ui` | pinned | MIT | System UI background | Bundled |
| `react-native-reanimated` | pinned by Expo | MIT | Animations | Bundled |
| `react-native-gesture-handler` | pinned by Expo | MIT | Gestures | Bundled |
| `react-native-safe-area-context` | pinned by Expo | MIT | Safe areas | Bundled |
| `react-native-screens` | pinned by Expo | MIT | Native screens | Bundled |
| `react-native-svg` | pinned by Expo | MIT | SVG primitives | Bundled |
| `react-native-worklets` | pinned by Expo | MIT | Worklet runtime | Bundled |
| `@shopify/flash-list` | 2.3.3 | MIT | List performance (planned) | Planned |
| `react-hook-form` | pinned | MIT | Forms | Bundled |
| `@hookform/resolvers` | pinned | MIT | Zod form resolver | Bundled |
| `zod` | 4.6.7 | MIT | Validation | Bundled |

NativeWind 5 requires the root `@expo/metro-config` → `lightningcss` 1.30.1 override; 1.33.0 fails to parse NativeWind 5 CSS (`Specifier` deserialize error). lightningcss is build-time only and is excluded from the Android bundle; the runtime audit passes. Web keeps 1.33.0 and excludes it from the standalone server bundle.

## 4. Shared and build/test tooling

| Package | Version | License | Use | Distribution |
|---|---|---|---|---|
| `typescript` | pinned | Apache-2.0 | Type system/compiler | Build-time |
| `drizzle-kit` | 0.31.11 | MIT | Migration generation | Build-time |
| `lightningcss` | 1.30.1 (mobile) / 1.33.0 (web) | MPL-2.0 | Build-time CSS compiler; excluded from distributed web/mobile bundles | Build-time |
| `eslint` | pinned | MIT | Lint | Build-time |
| `prettier` | pinned | MIT | Format | Build-time |
| `vitest` | pinned | MIT | Unit/integration tests (web/shared) | Build-time |
| `@testing-library/react` | pinned | MIT | Component tests | Build-time |
| `@testing-library/react-native` | pinned | MIT | Mobile component tests | Build-time |
| `jest` | pinned | MIT | Mobile test runner | Build-time |
| `jest-expo` | pinned | MIT | Expo Jest preset | Build-time |
| `playwright` | pinned | Apache-2.0 | Web E2E | Build-time |
| `lighthouse` | 12.8.2 (npx; not in lockfile) | Apache-2.0 | Accessibility audit | Dev-only, not distributed |
| `axe-core` | transitive (Lighthouse / `eslint-plugin-jsx-a11y`) | MPL-2.0 | Accessibility audit engine | Dev-only, not distributed |
| `tsx` | pinned | MIT | Script runner | Build-time |
| `@types/*` | pinned | MIT | Type declarations | Build-time |
| `expo-dev-client` | pinned | MIT | Development build (planned; not installed in WP1) | Planned |

## 5. Assets

| Asset | License | Terms | Use | Distribution |
|---|---|---|---|---|
| unDraw illustrations | unDraw License, Copyright 2026 Katerina Limpitsouni | Free commercial/personal use; no attribution; no compiling/redistributing as a pack or competing service; **no AI/ML training**; embedded brand logos are trademarks | 8 SVGs for login, dashboard banner, empty/no-result, no-outlet, access-denied, and not-found states. Web: `apps/web/public/illustrations/` + `SOURCES.md`; mobile: `apps/mobile/assets/illustrations/` + `SOURCES.md` | Bundled (web `<img>` and mobile generated `SvgXml`); no CDN or runtime fetch |
| Inter font | SIL OFL-1.1 | Free use/embedding; reserved font name; include OFL notice | UI typography | Self-hosted via `@fontsource-variable/inter` in web and bundled in mobile |
| Lucide icons | ISC | Attribution notice | Icons | Bundled |
| No stock photos, commercial icon packs, or third-party logos | — | — | — | — |

**unDraw process.**

WP9 vendors **eight** unDraw SVGs (login/workshop, welcome, no data, search, empty cart,
business shop, access denied, not found) under `apps/web/public/illustrations/` and mirrors the
same bytes to `apps/mobile/assets/illustrations/`. Both directories carry `SOURCES.md` with the
local file, unDraw title, source page, exact CDN URL, download date `2026-12-08`, original
SHA-256, vendored SHA-256, modification note, and licence. The mobile copy is byte-identical to
the web copy (same vendored SHA-256) and feeds `scripts/generate-mobile-illustrations.mjs`, which
embeds the SVGs as `SvgXml` strings; no Metro SVG loader or new asset dependency is used.

1. Download only the SVGs actually used; record the exact `media` URL, download date, and both
   SHA-256 values in the relevant `SOURCES.md`. A 404 stops the change and is re-resolved from the
   live unDraw index; do not substitute from memory.
2. Recolour only the palette (`#6c63ff` → `#d97706`; `#2f2e41`/`#3f3d56` → `#64748b`;
   `#f2f2f2`/`#e6e6e6` → `#cbd5e1`) and keep shapes unchanged. No CSS filter, `currentColor`,
   external `<image>`, `<script>`, or `<foreignObject>`.
3. Keep the unDraw license text in `THIRD_PARTY_NOTICES.md`.
4. Do not use the assets as training data for AI/ML, do not redistribute them as an illustration
   pack, and do not build a competing illustration service.
5. Do not use illustrations that imply endorsement or contain third-party brand logos.
6. Serve assets locally only. No `undraw.co` request at runtime; the accessibility re-audit
   observed zero external illustration requests.

## 6. Infrastructure and runtime images

| Component | License | Notes |
|---|---|---|
| PostgreSQL 17 (`postgres:17-alpine`) | PostgreSQL License | Database; permissive |
| Caddy 2 (`caddy:2-alpine`) | Apache-2.0 | TLS/reverse proxy |
| Node.js 24 | MIT | Application runtime |
| `pg_dump` / `pg_restore` | PostgreSQL License | Backup/restore |
| age (optional) | BSD-3-Clause | Optional backup encryption; not an application runtime dependency |
| Docker Engine | Apache-2.0 | Host tooling; not distributed |

**Base image boundary.** The container base OS includes separate programs under their own licenses (for example, Alpine's BusyBox is GPL-2.0 and musl is MIT). These are not linked into the application and are not distributed as application source; they remain under their own licenses. If the Buyer's policy requires an OS-level zero-GPL image, legal/ops must select and audit a compliant minimal base before handover. This is an open item, not a hidden exception.

## 6.1 WP6 in-repo Bluetooth transport

WP6 does not ship a third-party native Bluetooth printer library. The transport is a local Expo module at `apps/mobile/modules/bluetooth-escpos` (proprietary, in-repo Kotlin RFCOMM) and the ESC/POS receipt bytes are built by in-repo TypeScript. It links only AndroidX `core-ktx` (Apache-2.0), already present in the Android stack. `react-native-bluetooth-classic@1.73.0-rc.17` (MIT) was evaluated under ADR-0003 and removed after the G0 Gradle spike failed; it is not distributed. No JitPack artifact, DantSu library, Glide, GPL/AGPL/SSPL runtime, or `expo-print` is used.

## 7. Explicitly excluded

| Dependency/asset | Reason |
|---|---|
| GPL/AGPL/SSPL libraries | Policy |
| MinIO | AGPL-3.0 |
| Grafana | AGPL-3.0 |
| SheetJS `xlsx` (npm community build) | License/distribution ambiguity; ExcelJS chosen instead |
| `react-native-bluetooth-escpos-printer` | Old/unmaintained; not selected |
| `react-native-thermal-printer` | G0 failure: AGP 7.3/jcenter and no Expo plugin; `node_modules` patching prohibited |
| Commercial icon packs, stock photos, paid fonts | Policy |
| Sentry/analytics/feature-flag SDKs | Runtime processor/telemetry policy |
| Any EAS-hosted build dependency | Build processor; local Gradle/prebuild chosen |

## 8. Release audit procedure

```bash
# 1. Clean install from the lockfile
npm ci

# 2. Permissive runtime + standalone audit (see §1 for the allowlist)
npm run license:audit

# 3. Prove the gate rejects a GPL-only fixture and accepts a dual permissive OR
node scripts/license-audit.mjs --fixture scripts/fixtures/license-forbidden.json   # expect exit 1
node scripts/license-audit.mjs --fixture scripts/fixtures/license-allowed-or.json  # expect exit 0

# 4. Regenerate THIRD_PARTY_NOTICES.md from the installed dependency/asset set
npm run license:notices
```

The CI gate must fail on a forbidden license, a missing lockfile entry, or an unrecorded asset. `npm run license:notices` is implemented and must run at every release. The allowlist is defined in §1; the audit script and fixtures are part of the repository.

## 9. Open items

1. Re-audit transitive licenses before every release; the allowlist is defined in §1.
2. Confirm the base-image policy with the Buyer (Alpine OS components vs a stricter minimal base).
3. unDraw: 8 SVGs recorded with exact source URLs, download date, original/vendored SHA-256, and mobile mirror in `apps/web/public/illustrations/SOURCES.md` and `apps/mobile/assets/illustrations/SOURCES.md`; re-verify the files and licence before release.
4. Package the Inter OFL text with the web and mobile distributions.
5. Re-audit before handover and attach the generated notices to the handover pack.
