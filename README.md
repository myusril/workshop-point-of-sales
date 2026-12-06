# Workshop POS

A proprietary, single-tenant Point of Sale for a car workshop business with multiple isolated outlets. Web back office with Next.js + shadcn/ui; Android operations app with Expo/React Native + gluestack-ui.

**Status:** founding documentation is complete; the application scaffold is not implemented yet. See [docs/STATUS.md](docs/STATUS.md).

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
- REST `/api/v1` with shared Zod contracts; web uses the same server service layer directly.
- Better Auth, Drizzle ORM, PostgreSQL 17, Docker Compose (`db`, `migrate`, `web`, `caddy`).
- No runtime third-party processor, analytics, error tracking, or external LLM.

Full rationale and trade-offs: [ADR-0001](docs/adr/0001-stack-and-architecture.md).

## Documentation

| Document | Purpose |
|---|---|
| [docs/product/PRD.md](docs/product/PRD.md) | Product scope, personas, EARS requirements, acceptance criteria, roadmap |
| [docs/adr/0001-stack-and-architecture.md](docs/adr/0001-stack-and-architecture.md) | Stack, data model, API, deployment, alternatives |
| [docs/product/personal-data.md](docs/product/personal-data.md) | UU PDP engineering inventory; Buyer as Controller |
| [docs/ops/license-inventory.md](docs/ops/license-inventory.md) | Permissive-license policy and dependency inventory |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Third-party notices and asset licenses |
| [docs/ops/incident-response.md](docs/ops/incident-response.md) | Breach/incident runbook |
| [docs/STATUS.md](docs/STATUS.md) | Current state, roadmap, open decisions, handover checklist |
| [AGENTS.md](AGENTS.md) | Stack adapter, invariants, handover neutrality, quality gates |

## Quick start (planned)

The commands below are the target contract and land in WP1. They do not work until the scaffold is implemented.

```bash
cp .env.example .env
# replace every placeholder in .env
npm ci
npm run db:migrate
npm run bootstrap:owner
npm run dev
```

Production-style local stack:

```bash
docker compose up -d --build
curl -fsS http://localhost:3000/api/health
```

Mobile (Android development build):

```bash
npm run mobile:prebuild
npm run mobile:android
```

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
