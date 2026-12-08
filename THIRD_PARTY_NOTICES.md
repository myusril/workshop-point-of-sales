# Third-Party Notices — Workshop POS

This file records the third-party software and assets used by Workshop POS. It is a **founding notice set**; the release build must regenerate it from the lockfile and asset list so that every transitive license text and copyright notice shipped with the product is included.

- License policy and audit procedure: [docs/ops/license-inventory.md](docs/ops/license-inventory.md)
- Generated release package table: [docs/handover/third-party-notices.generated.md](docs/handover/third-party-notices.generated.md) (from `npm run license:notices`; do not hand-edit)
- Application dependencies are permissive-only: MIT, MIT-0, Apache-2.0, ISC, BSD, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0, OFL, PostgreSQL License. Dual-licensed packages are used under the permissive alternative.
- No GPL, AGPL, SSPL, Commons Clause, BSL, Elastic License, or commercial runtime asset is used.
- No runtime third-party service, analytics, error tracking, or AI/LLM processor is used.

## 1. Application dependencies

| Package / component | License | Upstream |
|---|---|---|
| Next.js | MIT | https://github.com/vercel/next.js |
| React, React DOM | MIT | https://github.com/facebook/react |
| TypeScript | Apache-2.0 | https://github.com/microsoft/TypeScript |
| Tailwind CSS | MIT | https://github.com/tailwindlabs/tailwindcss |
| shadcn/ui (copied components) | MIT | https://github.com/shadcn-ui/ui |
| Radix UI primitives | MIT | https://github.com/radix-ui/primitives |
| Lucide (web and React Native) | ISC | https://github.com/lucide-icons/lucide |
| class-variance-authority | Apache-2.0 | https://github.com/joe-bell/cva |
| clsx | MIT | https://github.com/lukeed/clsx |
| tailwind-merge | MIT | https://github.com/dcastil/tailwind-merge |
| next-themes | MIT | https://github.com/pacocoursey/next-themes |
| Sonner | MIT | https://github.com/emilkowalski/sonner |
| cmdk | MIT | https://github.com/pacocoursey/cmdk |
| tw-animate-css | MIT | https://github.com/Wombosvideo/tw-animate-css |
| Vaul | MIT | https://github.com/emilkowalski/vaul |
| React Day Picker | MIT | https://github.com/gpbl/react-day-picker |
| Embla Carousel | MIT | https://github.com/davidjerleke/embla-carousel |
| input-otp | MIT | https://github.com/guilherme-dvl/input-otp |
| Recharts | MIT | https://github.com/recharts/recharts |
| TanStack Query | MIT | https://github.com/TanStack/query |
| TanStack Table | MIT | https://github.com/TanStack/table |
| React Hook Form | MIT | https://github.com/react-hook-form/react-hook-form |
| @hookform/resolvers | MIT | https://github.com/react-hook-form/resolvers |
| Zod | MIT | https://github.com/colinhacks/zod |
| date-fns | MIT | https://github.com/date-fns/date-fns |
| Drizzle ORM | Apache-2.0 | https://github.com/drizzle-team/drizzle-orm |
| Drizzle Kit | MIT | https://github.com/drizzle-team/drizzle-kit-mirror |
| node-postgres (`pg`) | MIT | https://github.com/brianc/node-postgres |
| Better Auth | MIT | https://github.com/better-auth/better-auth |
| @react-pdf/renderer (bundled for WP3 invoice PDF) | MIT | https://github.com/diegomura/react-pdf |
| ExcelJS (bundled for WP2 `.xlsx` import/export) | MIT | https://github.com/exceljs/exceljs |
| Pino | MIT | https://github.com/pinojs/pino |
| Expo / Expo Router / Expo modules | MIT | https://github.com/expo/expo |
| React Native | MIT | https://github.com/facebook/react-native |
| gluestack-ui | MIT | https://github.com/gluestack/gluestack-ui |
| NativeWind 5.0.0-rc.2 | MIT | https://github.com/nativewind/nativewind |
| react-native-css 4.0.0-rc.1 | MIT | https://github.com/nativewind/react-native-css |
| lightningcss 1.30.1 (mobile build) / 1.33.0 (web build) | MPL-2.0 | https://github.com/parcel-bundler/lightningcss |
| Bluetooth ESC/POS transport (`apps/mobile/modules/bluetooth-escpos`, in-repo module) | Proprietary / UNLICENSED (not third-party) | In-repo Kotlin RFCOMM transport + TypeScript ESC/POS builder |
| AndroidX core-ktx | Apache-2.0 | https://developer.android.com/jetpack/androidx |
| react-native-reanimated | MIT | https://github.com/software-mansion/react-native-reanimated |
| react-native-gesture-handler | MIT | https://github.com/software-mansion/react-native-gesture-handler |
| react-native-safe-area-context | MIT | https://github.com/th3rdwave/react-native-safe-area-context |
| react-native-screens | MIT | https://github.com/software-mansion/react-native-screens |
| @shopify/flash-list | MIT | https://github.com/Shopify/flash-list |
| Vitest | MIT | https://github.com/vitest-dev/vitest |
| Testing Library | MIT | https://github.com/testing-library |
| Jest / jest-expo | MIT | https://github.com/jestjs/jest |
| Playwright | Apache-2.0 | https://github.com/microsoft/playwright |
| ESLint | MIT | https://github.com/eslint/eslint |
| Prettier | MIT | https://github.com/prettier/prettier |
| tsx | MIT | https://github.com/privatenumber/tsx |

**License texts and copyright notices.** Each dependency's `LICENSE`/`NOTICE` file is retained in its package and must be reproduced in the release notices bundle. The release command `npm run license:notices` (implemented in WP1) generates the complete transitive list and copies the required texts into the distribution. Until then, this table is the direct-dependency record.

**Build-only note.** `lightningcss` is a build-time CSS compiler. It is not included in the web standalone server bundle or the Android bundle; MPL-2.0 therefore does not apply to the distributed runtime. The Android build pins `lightningcss` 1.30.1 via a scoped root `@expo/metro-config` override because 1.33.0 cannot parse NativeWind 5 CSS; web keeps 1.33.0.

## 2. Runtime images and infrastructure

| Component | License | Notes |
|---|---|---|
| PostgreSQL 17 | PostgreSQL License | Database |
| Caddy 2 | Apache-2.0 | TLS/reverse proxy |
| Node.js 24 | MIT | Application runtime |
| age (optional) | BSD-3-Clause | Optional backup encryption |
| Docker Engine | Apache-2.0 | Host tooling; not distributed |

The container base OS contains separate programs under their own licenses (for example, Alpine BusyBox GPL-2.0 and musl MIT). They are not linked into the application. See the base-image boundary note in the license inventory.

## 3. unDraw illustrations

WP9 bundles **eight** unDraw SVGs on web and mobile. Source, exact CDN URL, download date
(`2026-12-08`), original/vendored SHA-256, recolour note, and mobile mirror are recorded in
[`apps/web/public/illustrations/SOURCES.md`](apps/web/public/illustrations/SOURCES.md) and
[`apps/mobile/assets/illustrations/SOURCES.md`](apps/mobile/assets/illustrations/SOURCES.md).

| Local file | unDraw title | Use |
|---|---|---|
| `login-workshop.svg` | Car repair | Web login aside |
| `dashboard-welcome.svg` | Welcome | Dashboard banner |
| `empty-no-data.svg` | No data | Generic empty state |
| `no-results-search.svg` | The search | Search no-results |
| `empty-cart.svg` | Empty cart | POS/mobile empty cart |
| `no-outlet-store.svg` | Business shop | No outlet |
| `access-denied-security.svg` | Access denied | Access denied |
| `page-not-found.svg` | Not found | Not found |

Only the palette was recoloured (`#6c63ff` → `#d97706`; `#2f2e41`/`#3f3d56` → `#64748b`;
`#f2f2f2`/`#e6e6e6` → `#cbd5e1`); shapes are unchanged. Mobile uses the same bytes embedded as
`SvgXml`; no external CDN or runtime fetch is used. These assets are **not** used for AI/ML
training, fine-tuning, or dataset creation, and are **not** redistributed as an asset pack or
competing service.

### unDraw License

Copyright 2026 Katerina Limpitsouni

All images, assets and vectors published on unDraw can be used for free. You can use them for noncommercial and commercial purposes. You do not need to ask permission from or provide credit to the creator or unDraw.

More precisely, unDraw grants you a nonexclusive, worldwide copyright license to download, copy, modify, distribute, perform, and use the assets provided from unDraw for free, including for commercial purposes, without permission from or attributing the creator or unDraw. This license does not include the right to compile assets, vectors or images from unDraw to replicate a similar or competing service, in any form or distribute the assets in packs or otherwise. This extends to automated and non-automated ways to link, embed, scrape, search or download the assets included on the website without our consent.

Additionally, this license explicitly prohibits the use of unDraw assets, vectors, and images for training, fine-tuning, or developing artificial intelligence, machine learning models, or similar technologies. This includes but is not limited to:

- Using the assets as training data for generative AI models
- Incorporating the assets into machine learning datasets
- Fine-tuning a machine learning model
- Using the assets to train, validate, or test AI systems
- Any automated processing of the assets for AI/ML model development

Any such use requires separate explicit written permission from unDraw.

Brand logos included in unDraw assets are registered trademarks of their respective owners and are provided for representational purposes only; they must not be used otherwise.

## 4. Fonts

**Inter** is licensed under the SIL Open Font License, Version 1.1. The font is self-hosted; no font CDN is used. The OFL text and copyright notice must be distributed with the font files in the web and mobile builds. Official text: https://openfontlicense.org/open-font-license-official-text/

## 5. No third-party runtime services

The default deployment does not send personal data to analytics, error tracking, feature flags, push notification, email, SMS, payment gateway, AI/LLM, or cloud storage services. Optional Buyer-configured services (offsite backup, Google Play distribution, SMTP) are outside the default and must be recorded in `docs/product/personal-data.md` before use.

## 6. Reporting

License questions or notices should be directed to the repository owner until handover, and to the Buyer's designated contact after handover. Do not add a dependency or asset that is not on the allowlist without written approval and an ADR.
