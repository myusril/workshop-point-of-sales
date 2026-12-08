# Workshop POS

A proprietary, single-tenant Point of Sale for a car workshop business with multiple isolated outlets. Web back office with Next.js + shadcn/ui; Android operations app with Expo/React Native + gluestack-ui.

**Status:** WP9 (shadcn/ui docs parity, dashboard banner, POS split-pane + service catalogue, unDraw web/mobile) is code/QA complete; Founder visual review and merge pending. See [docs/STATUS.md](docs/STATUS.md).

## What it does

- One **service transaction** per visit, combining labour and parts, or either alone.
- Transactions are final on save; mistakes are corrected by an audited void with a reason.
- Unpaid, partial (DP), and paid invoices; cash, transfer, static QRIS, and EDC payments.
- Outlet-scoped customers and vehicles with full service history.
- Global parts catalogue with per-outlet stock and immutable movements.
- Supplier PO, partial receiving, supplier invoices, partial payments, and aging.
- Official Excel onboarding for customers, vehicles, and parts.
- Web thermal/A4 receipts; Android Bluetooth ESC/POS printing with PDF fallback.
- Owner consolidated reports; outlet-level admin/cashier/mechanic access.

Explicit non-goals: work-order status workflow, booking, loyalty, commission, payment gateway, e-Faktur, full accounting, WhatsApp automation, vehicle photos, barcode, offline queue, iOS Bluetooth, multi-tenant SaaS.

## Architecture

```mermaid
graph LR
  Browser["Web browser"] --> Caddy["Caddy TLS"]
  Android["Android app"] -->|HTTPS REST| Caddy
  Caddy --> Web["Next.js 16 web + /api/v1"]
  Web --> DB[("PostgreSQL 17")]
  Android -->|Bluetooth ESC/POS| Printer["Thermal printer"]
```

- Monorepo: `apps/web`, `apps/mobile`, `packages/contracts`, `packages/domain`, `packages/config`.
- Web: Next.js 16 + shadcn/ui. Mobile: Expo SDK 58 + Expo Router + gluestack-ui v5 + NativeWind 5 RC.
- REST `/api/v1` with shared Zod contracts; web uses the same server service layer directly.
- Better Auth, Drizzle ORM, PostgreSQL 17, Docker Compose (`db`, `migrate`, `web`, `caddy`).
- No runtime third-party processor, analytics, error tracking, or external LLM.

Full rationale and trade-offs: [ADR-0001](docs/adr/0001-stack-and-architecture.md).

## Documentation

| Document                                                                           | Purpose                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [docs/product/PRD.md](docs/product/PRD.md)                                         | Product scope, personas, EARS requirements, acceptance criteria, roadmap |
| [docs/adr/0001-stack-and-architecture.md](docs/adr/0001-stack-and-architecture.md) | Stack, data model, API, deployment, alternatives |
| [docs/adr/0002-mobile-stack-pins-and-permissive-license-allowlist.md](docs/adr/0002-mobile-stack-pins-and-permissive-license-allowlist.md) | WP1 mobile stack pins, WP2 ExcelJS/Zlib amendment, and permissive-license allowlist expansion |
| [docs/adr/0003-bluetooth-classic-transport.md](docs/adr/0003-bluetooth-classic-transport.md) | WP6 Bluetooth Classic transport amendment and in-repo ESC/POS receipt builder |
| [docs/product/personal-data.md](docs/product/personal-data.md)                     | UU PDP engineering inventory; Buyer as Controller                        |
| [docs/ops/license-inventory.md](docs/ops/license-inventory.md)                     | Permissive-license policy and dependency inventory                       |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)                                   | Third-party notices and asset licenses                                   |
| [docs/ops/incident-response.md](docs/ops/incident-response.md)                     | Breach/incident runbook                                                  |
| [docs/ops/backup-restore.md](docs/ops/backup-restore.md)                           | Backup/restore policy, commands, drill evidence, failure modes           |
| [docs/ops/retention.md](docs/ops/retention.md)                                     | Report-only retention schedule, output, warning codes                    |
| [docs/handover.md](docs/handover.md)                                               | Handover pack: deploy, operations, demo, device checklist, open decisions |
| [docs/handover/third-party-notices.generated.md](docs/handover/third-party-notices.generated.md) | Generated release package notices                         |
| [docs/STATUS.md](docs/STATUS.md)                                                   | Current state, roadmap, open decisions, handover checklist               |
| [AGENTS.md](AGENTS.md)                                                             | Stack adapter, invariants, handover neutrality, quality gates            |

## Quick start

Requires Node 24 and npm 11+. Copy `.env.example` to `.env` and replace every
placeholder. For a database running on the host, point `DATABASE_URL` at
`localhost`; inside Compose it must use the `db` hostname.

```bash
cp .env.example .env
# replace every placeholder in .env
npm ci
npm run db:migrate
npm run bootstrap:owner
npm run dev
# http://localhost:3000/login
```

Production-style local stack (PostgreSQL 17, one-shot migrator, web, Caddy):

```bash
docker compose up -d --build
curl -fsS http://localhost:3000/api/health
docker compose --profile tools run --rm tools npm run bootstrap:owner
docker compose --profile tools run --rm tools npm run db:seed:demo
```

`SEED_DEMO_DATA=true` is required for demo data; the seed refuses otherwise and
uses synthetic names, `example.com` emails, and fictional plates/phones.

### Quality gates

```bash
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run test:mobile
npm run mobile:export
npm run test:integration
npm run build
npm run license:audit
npm run test:e2e
# Aggregate gate:
sh scripts/check.sh
```

`test:integration` and `test:e2e` start disposable PostgreSQL 17 containers
unless `TEST_DATABASE_URL` / `E2E_DATABASE_URL` is supplied. Docker is required
for those paths.

### Database and operations

```bash
npm run db:generate   # schema -> drizzle/ SQL migration (forward-only)
npm run db:migrate
scripts/backup.sh     # 0700 dir / 0600 file; 7 daily + 4 weekly ISO snapshots
# Restore only into a distinct, disposable database; the script refuses the live
# URL/database name and prints only the redacted target name.
RESTORE_DATABASE_URL=postgres://... scripts/restore.sh backups/<file>.dump --yes
npm run --silent retention:report   # report-only counts; never deletes/anonymises
npm run license:audit
npm run license:notices
```

Backup/restore operations, encryption/offsite decisions, and the latest drill are in
[docs/ops/backup-restore.md](docs/ops/backup-restore.md). Retention remains report-only until the
Buyer confirms the policy: [docs/ops/retention.md](docs/ops/retention.md). The full handover pack,
including deployment, demo script, reference-device checklist, and open decisions, is
[docs/handover.md](docs/handover.md).

### Android app

The Android operations app covers the Cashier till (customer/vehicle selection,
labour/parts/mixed transactions final on save, payments, history, ESC/POS
Bluetooth receipts, server A4 PDF/share) and a read-only Mechanic surface
(assigned labour rows and vehicle service history with no financial or contact
data). It is online-first: no offline queue, void, edit, iOS, Expo Go, or EAS.
Bluetooth printing targets paired Bluetooth Classic SPP ESC/POS printers at 58
or 80 mm; PDF/share is always available as fallback. The transport is a local
Kotlin RFCOMM module with an in-repo ESC/POS builder (ADR-0003), produced by a
local development build:

```bash
# Prerequisites: JDK 17, Android SDK + platform tools, an emulator or device.
npm run mobile:prebuild    # expo prebuild --platform android
(cd apps/mobile/android && ./gradlew :app:assembleDebug)
npm run mobile:android     # expo run:android (development build)
npm run mobile:export      # bundle-only gate; no device required
npm run test:mobile
```

Printing is verified only by the documented reference-device checklist; CI
verifies typecheck/lint/Jest/export/Gradle only. See
[apps/mobile/README.md](apps/mobile/README.md) for permissions, capability, and
printer compatibility.

The mobile stack pins NativeWind 5.0.0-rc.2 (required by gluestack-ui v5). Root
`package.json` overrides `@expo/metro-config`'s `lightningcss` to 1.30.1 because
1.33.0 cannot parse NativeWind 5 CSS; web keeps 1.33.0. Do not remove the
override without re-running `npm run mobile:export`.

Set `EXPO_PUBLIC_API_URL` to the HTTPS API origin. The Android app uses
`Authorization: Bearer <token>` for `/api/v1/*` and stores the token in
`expo-secure-store`.

For a physical Android device on the LAN, set the server's
`BETTER_AUTH_TRUSTED_ORIGINS` to the same origin as `EXPO_PUBLIC_API_URL`
(comma-separated for multiple origins), for example
`http://192.168.1.50:3000`. Production should trust only the public app origin.

## Repository layout

```text
apps/web/                 Next.js App Router, route handlers, server services
apps/mobile/              Expo Android app
packages/contracts/       Zod schemas and shared DTOs
packages/domain/          Money, tax, numbering, permission logic
packages/config/          Shared tooling presets
docker/                   Compose, Caddyfile, entrypoints
drizzle/                  Forward-only SQL migrations
docs/                     Product, architecture, privacy, ops, status
scripts/                  Backup, restore, bootstrap, license audit
```

## Contributing

1. Read [AGENTS.md](AGENTS.md) and the relevant PRD/ADR section.
2. Work on a branch/worktree created by the repository's task workflow; `main` is brief-only.
3. Keep changes inside the assigned paths; do not add a dependency without a license check.
4. Run the narrow checks for the change, then the aggregate gate at the join.
5. Do not commit secrets, real personal data, local paths, or vendor-specific configuration.

## License

Proprietary. Copyright ownership transfers to the Buyer under the handover agreement. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
