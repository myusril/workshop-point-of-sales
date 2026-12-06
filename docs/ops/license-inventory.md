# License Inventory — Workshop POS

| Field | Value |
|---|---|
| Status | Founding inventory; re-audit at every release and before handover |
| Date | 2026-12-06 |
| Policy | Permissive-only application dependencies; zero GPL/AGPL/SSPL/commercial runtime assets |
| Related | [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), [ADR-0001](../adr/0001-stack-and-architecture.md) |

## 1. Policy

**Allowed application licenses:** MIT, MIT-0, Apache-2.0, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0, SIL OFL-1.1, PostgreSQL License. The expansion beyond the original examples is recorded in [ADR-0002](../adr/0002-mobile-stack-pins-and-permissive-license-allowlist.md).

**Forbidden application licenses:** GPL-2.0/3.0, AGPL-3.0, SSPL, Commons Clause, Business Source License (BSL), Elastic License, Server Side Public License, and any commercial runtime asset that requires a paid license or telemetry.

**Rules.**

1. Every direct dependency must be on the allowlist before it is added.
2. Transitive dependencies are audited from the lockfile at release; a forbidden transitive license blocks the release.
3. Assets (illustrations, fonts, icons) are vendored and recorded separately. No external CDN at runtime.
4. No runtime third-party service, analytics, error tracking, feature flag, or AI/LLM processor.
5. A license exception requires written Founder/Buyer approval and a new ADR. None are approved today.
6. The container base OS is a separate aggregate work, not linked application code. Its own licenses apply; see §7.
7. Host tooling that is not distributed (git, npm CLI, Docker Engine) is outside this inventory.
8. SPDX `OR` expressions pass when at least one alternative is allowed; `AND` requires every part. Dual-licensed packages such as `(BSD-3-Clause OR GPL-2.0)` are used under the permissive alternative; GPL/AGPL/SSPL-only packages fail the audit.

## 2. Web runtime dependencies

| Package | Version | License | Use | Distribution |
|---|---|---|---|---|
| `next` | 16.5.0 | MIT | Web framework, server, routing | Bundled |
| `react` | 19.3.1 | MIT | UI runtime | Bundled |
| `react-dom` | 19.3.1 | MIT | Web renderer | Bundled |
| `tailwindcss` | 4.3.5 | MIT | Styling; generated CSS | Bundled |
| `shadcn` (CLI) | 4.24.1 | MIT | Component scaffolding; components are copied into the repo | Source |
| `@radix-ui/*` | pinned | MIT | Accessible primitives used by shadcn/ui | Bundled |
| `lucide-react` | 1.88.0 | ISC | Icons | Bundled |
| `class-variance-authority` | 0.7.1 | Apache-2.0 | Variant styling | Bundled |
| `clsx` | 2.1.1 | MIT | Class composition | Bundled |
| `tailwind-merge` | 3.7.3 | MIT | Class conflict resolution | Bundled |
| `next-themes` | 0.4.6 | MIT | Light/dark theme | Bundled |
| `sonner` | 2.0.8 | MIT | Toasts | Bundled |
| `cmdk` | 1.1.1 | MIT | Command palette (if used) | Bundled |
| `vaul` | 1.1.2 | MIT | Drawer primitive (if used) | Bundled |
| `react-day-picker` | 10.0.2 | MIT | Date picker (if used) | Bundled |
| `embla-carousel-react` | 8.6.0 | MIT | Carousel primitive (if used) | Bundled |
| `input-otp` | 1.5.0 | MIT | OTP input (if used) | Bundled |
| `recharts` | 3.11.3 | MIT | Charts | Bundled |
| `@tanstack/react-query` | pinned | MIT | Client data fetching | Bundled |
| `@tanstack/react-table` | pinned | MIT | Data tables | Bundled |
| `react-hook-form` | pinned | MIT | Forms | Bundled |
| `@hookform/resolvers` | 7.0.12 | MIT | Zod form resolver | Bundled |
| `zod` | 4.6.7 | MIT | Validation and contracts | Bundled |
| `date-fns` | pinned | MIT | Date formatting/arithmetic | Bundled |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | SQL ORM | Bundled |
| `pg` | 8.23.1 | MIT | PostgreSQL driver | Bundled |
| `better-auth` | 1.7.29 | MIT | Authentication | Bundled |
| `@react-pdf/renderer` | 4.9.2 | MIT | Invoice PDF generation | Bundled |
| `exceljs` | 4.4.0 | MIT | `.xlsx` import/export | Bundled |
| `pino` | 10.4.0 | MIT | Structured JSON logging | Bundled |

## 3. Mobile runtime dependencies

| Package | Version | License | Use | Distribution |
|---|---|---|---|---|
| `expo` | 58.1.1 | MIT | React Native toolchain/runtime | Bundled |
| `expo-router` | 58.0.34 | MIT | File-based navigation | Bundled |
| `react-native` | pinned by Expo SDK 58 | MIT | Native runtime | Bundled |
| `gluestack-ui` (CLI) | 5.0.3 | MIT | Component scaffolding; components are copied into the repo | Source |
| `@gluestack-ui/core` | 5.0.16 | MIT | Universal component primitives | Bundled |
| `@gluestack-ui/config` | 1.1.20 | ISC | Default theme/config | Bundled |
| `@gluestack-ui/utils` | 5.0.6 | MIT | Hooks/utilities | Bundled |
| `nativewind` | 5.0.0-rc.2 | MIT | Tailwind styling for React Native; pinned RC required by gluestack-ui v5 | Bundled |
| `react-native-css` | 4.0.0-rc.1 | MIT | NativeWind 5 CSS compiler/runtime | Bundled |
| `tailwindcss` | 4.1.18 | MIT | Mobile styling | Bundled |
| `lucide-react-native` | 1.88.0 | ISC | Icons | Bundled |
| `react-native-thermal-printer` | 2.3.6 | MIT | Android ESC/POS Bluetooth printing (planned WP6; not installed in WP1) | Planned |
| `expo-secure-store` | 58.0.3 | MIT | Secure token storage | Bundled |
| `expo-print` | 58.0.9 | MIT | HTML → PDF fallback | Bundled |
| `expo-sharing` | 58.0.24 | MIT | Share PDF/receipt | Bundled |
| `expo-file-system` | pinned | MIT | File handling | Bundled |
| `expo-font` | pinned | MIT | Font loading | Bundled |
| `expo-splash-screen` | pinned | MIT | Splash screen | Bundled |
| `expo-status-bar` | pinned | MIT | Status bar | Bundled |
| `expo-constants` | pinned | MIT | Runtime config | Bundled |
| `expo-linking` | pinned | MIT | Deep links | Bundled |
| `react-native-reanimated` | pinned by Expo | MIT | Animations | Bundled |
| `react-native-gesture-handler` | pinned by Expo | MIT | Gestures | Bundled |
| `react-native-safe-area-context` | pinned by Expo | MIT | Safe areas | Bundled |
| `react-native-screens` | pinned by Expo | MIT | Native screens | Bundled |
| `@shopify/flash-list` | 2.3.3 | MIT | List performance (if used) | Bundled |
| `@tanstack/react-query` | pinned | MIT | Server state | Bundled |
| `react-hook-form` | pinned | MIT | Forms | Bundled |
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
| `tsx` | pinned | MIT | Script runner | Build-time |
| `dotenv` | pinned | BSD-2-Clause | Local env loading for scripts | Build-time |
| `pino-pretty` | pinned | MIT | Human-readable dev logs | Build-time |
| `@types/*` | pinned | MIT | Type declarations | Build-time |
| `expo-dev-client` | pinned | MIT | Development build | Build-time |
| `expo-build-properties` | pinned | MIT | Native build config | Build-time |

## 5. Assets

| Asset | License | Terms | Use | Distribution |
|---|---|---|---|---|
| unDraw illustrations | unDraw License, Copyright 2026 Katerina Limpitsouni | Free commercial/personal use; no attribution; no compiling/redistributing as a pack or competing service; **no AI/ML training**; embedded brand logos are trademarks | Empty states, onboarding, login | Selected SVGs vendored in `apps/web/public/illustrations/` and `apps/mobile/assets/illustrations/` |
| Inter font | SIL OFL-1.1 | Free use/embedding; reserved font name; include OFL notice | UI typography | Self-hosted via `next/font` and bundled in mobile |
| Lucide icons | ISC | Attribution notice | Icons | Bundled |
| No stock photos, commercial icon packs, or third-party logos | — | — | — | — |

**unDraw process.**

1. Download only the SVGs actually used; record the source URL and download date in `apps/web/public/illustrations/SOURCES.md`.
2. Keep the unDraw license text in `THIRD_PARTY_NOTICES.md`.
3. Do not use the assets as training data for AI/ML, do not redistribute them as an illustration pack, and do not build a competing illustration service.
4. Do not use illustrations that imply endorsement or contain third-party brand logos.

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

## 7. Explicitly excluded

| Dependency/asset | Reason |
|---|---|
| GPL/AGPL/SSPL libraries | Policy |
| MinIO | AGPL-3.0 |
| Grafana | AGPL-3.0 |
| SheetJS `xlsx` (npm community build) | License/distribution ambiguity; ExcelJS chosen instead |
| `react-native-bluetooth-escpos-printer` | Old/unmaintained; `react-native-thermal-printer` chosen |
| Commercial icon packs, stock photos, paid fonts | Policy |
| Sentry/analytics/feature-flag SDKs | Runtime processor/telemetry policy |
| Any EAS-hosted build dependency | Build processor; local Gradle/prebuild chosen |

## 8. Release audit procedure

```bash
# 1. Clean install from the lockfile
npm ci

# 2. Production dependency licenses (web + mobile + shared)
npx license-checker --production \
  --onlyAllow "MIT;Apache-2.0;ISC;BSD-2-Clause;BSD-3-Clause;0BSD;PostgreSQL"

# 3. Inventory for the notices file
npx license-checker --production --summary

# 4. Verify no forbidden strings in the lockfile
rg -i "gpl|agpl|sspl|commons clause|business source|elastic license" package-lock.json

# 5. Regenerate THIRD_PARTY_NOTICES.md from the lockfile and asset list
npm run license:notices
```

The CI gate must fail on a forbidden license, a missing lockfile entry, or an unrecorded asset. `npm run license:notices` is a release script to be implemented in WP1; until then, this inventory and `THIRD_PARTY_NOTICES.md` are updated manually.

## 9. Open items

1. Audit transitive licenses after the monorepo scaffold and lock the allowlist command.
2. Confirm the base-image policy with the Buyer (Alpine OS components vs a stricter minimal base).
3. Record the exact unDraw SVGs, source URLs, and download dates.
4. Package the Inter OFL text with the web and mobile distributions.
5. Re-audit before handover and attach the generated notices to the handover pack.
