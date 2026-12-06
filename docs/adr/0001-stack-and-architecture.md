# ADR-0001 — Stack and Architecture

| Field | Value |
|---|---|
| Status | Accepted; mobile stack pins amended by ADR-0002 |
| Date | 2026-12-06 |
| Deciders | Product founder; engineering |
| Related | [PRD](../product/PRD.md), [personal-data](../product/personal-data.md), [license inventory](../ops/license-inventory.md) |

## Context

The product is a **single-tenant, buyer-hosted Point of Sale for a car workshop business** that may operate several outlets. A prospective buyer will evaluate a demo and may purchase the source and deployment.

Fixed constraints from discovery:

- Web back office with **Next.js + shadcn/ui**; Android operations app with **React Native/Expo + gluestack-ui**; illustrations from **unDraw**.
- A cashier creates one **service transaction** combining labour and parts, or either alone. There is no work-order status workflow. Transactions are final on save; mistakes are corrected by an audited **void** with a reason. Payment may be unpaid, partial, or paid, and can be recorded after save.
- **Multi-outlet with isolation**: customers and vehicles belong to one outlet; the parts catalogue is global but stock is per outlet; the Owner sees all outlets and consolidated reports.
- **Supplier PO + payables**: PO, goods receipt, supplier invoice, partial payments, aging.
- **Android Bluetooth thermal printing**; browser thermal print and PDF on web.
- **Excel (.xlsx) onboarding** for customers, vehicles, and parts.
- **Online-first**, no offline transaction queue.
- **Permissive licenses only**; no GPL/AGPL/SSPL; zero hidden third-party runtime processors; Buyer becomes Data Controller at handover; synthetic demo data only.
- Small team, low operational capacity; buyer can run a single VPS.

Assumed scale: 1 business, 1–10 outlets, ≤ 100 users, ≤ 100k transactions/year. This is not a multi-tenant SaaS.

## Decision

Adopt a **TypeScript monorepo** with a Next.js full-stack web/API app, an Expo Android app, a shared contracts package, PostgreSQL, Drizzle ORM, Better Auth, and Docker Compose deployment.

### 1. Repository layout

```text
apps/
  web/                 Next.js 16 App Router: UI + REST API + server services
  mobile/              Expo SDK 58 + Expo Router: Android till
packages/
  contracts/           Zod schemas + shared DTOs for HTTP and forms
  domain/              Pure money, tax, invoice-number, permission logic
  config/              Shared TypeScript, ESLint, Prettier presets
docker/                Compose, Caddyfile, entrypoints
drizzle/               Generated SQL migrations (forward-only)
docs/                  PRD, ADR, privacy, ops, status
scripts/               backup, restore, bootstrap, license audit
```

Use **npm workspaces** with a committed `package-lock.json`. No Turborepo/Nx in the MVP; the workspace is small and native task runners are enough.

### 2. Web

- **Next.js 16 App Router**, React 19, TypeScript strict.
- **Tailwind CSS 4** + **shadcn/ui** components vendored into the repo; Radix primitives; **Lucide** icons.
- Server Components for reads; Server Actions for web mutations; both call a server-only service layer.
- **Recharts** with shadcn chart primitives for reports; **TanStack Table** for data grids; **react-hook-form + Zod** for forms.
- Self-hosted **Inter** via `@fontsource-variable/inter`; no font CDN.
- Light-first theme with dark mode; neutral slate + amber accent; tokens rebrandable.

### 3. Mobile

- **Expo SDK 58** with **Expo Router**; **React Native 0.88**; **gluestack-ui v5** copy-paste components.
- See [ADR-0002](0002-mobile-stack-pins-and-permissive-license-allowlist.md) for the WP1 NativeWind/lightningcss pins and the permissive-license allowlist expansion.
- **NativeWind 5.0.0-rc.2** + **react-native-css 4.0.0-rc.1** + Tailwind 4.1.18 are pinned because gluestack-ui v5 requires NativeWind 5; NativeWind 4.2.7 is the stable Tailwind 3 line and is incompatible.
- Root `package.json` has a scoped override: `@expo/metro-config` → `lightningcss` 1.30.1. lightningcss 1.33.0 fails to parse NativeWind 5 CSS with `failed to deserialize; expected an object-like struct named Specifier`; 1.30.1 bundles the Android app successfully. Web keeps lightningcss 1.33.0. Do not remove the override without re-running the Android export.
- Android-first. iOS is not in the MVP.
- **TanStack Query** for server state; **react-hook-form + Zod** for forms; **expo-secure-store** for bearer tokens.
- **expo-print** + **expo-sharing** for PDF fallback; **react-native-thermal-printer** (MIT) for Android ESC/POS Bluetooth.
- Requires an **Expo development build / prebuild**, not Expo Go, because of the native Bluetooth module. Build locally with Gradle; do not make EAS a runtime or handover dependency.
- No push notifications, camera, barcode, or offline queue in the MVP.

### 4. Backend and API

- Next.js **Route Handlers** under `/api/v1` serve the mobile app; web Server Components/Actions call the same **server-only service layer** directly.
- **REST + JSON**, not tRPC/GraphQL: the mobile client is not a React Server Component, and REST is easier to document, test, and hand over.
- **Zod** schemas in `packages/contracts` validate every request, response, form, and import row.
- Response conventions:
  - Success: `{ "data": ..., "nextCursor"?: string }`
  - Error: `{ "error": { "code": string, "message": string, "details"?: unknown } }`
  - Cursor pagination on all lists; no unbounded queries.
- `Idempotency-Key` required on transaction and payment creation; stored in `idempotency_keys` with request hash and result reference.
- Business logic lives in `apps/web/src/server/services/*`, not in route handlers or components.

### 5. Database

- **PostgreSQL 17** (PostgreSQL License) as the only stateful service.
- **Drizzle ORM 0.45 + Drizzle Kit**; SQL migrations committed under `drizzle/`; forward-only.
- UUID primary keys (`gen_random_uuid()`), `timestamptz`, `numeric(14,2)` for IDR amounts, `numeric(14,3)` for quantities.
- Money and tax pure functions in `packages/domain`, unit-tested; no floating point.
- **Application-layer outlet scoping**: every repository function takes an `outletId` derived from the session; Owner may pass `all`. Postgres RLS is not used in the MVP because the app uses a single DB role and RLS adds operational complexity; the trade-off is compensated by repository design and an authorization test matrix.
- DB constraints are the last line of defence: unique invoice numbers per outlet, unique stock per outlet/part, non-negative amounts, positive quantities, FK `RESTRICT` for financial rows.
- Invoice numbers use a `document_sequences` row locked with `SELECT ... FOR UPDATE` inside the same transaction as the invoice insert; a unique constraint catches any race.
- Stock uses an immutable `stock_movements` ledger plus a maintained `inventory_stock.quantity_on_hand`; both update in one transaction, and a reconciliation test compares them.

### 6. Authentication and authorization

- **Better Auth 1.7** (MIT), self-hosted, Drizzle adapter.
- Email/password only. **No public sign-up**; the first Owner is created by a CLI bootstrap; Owners create staff accounts and share credentials out of band. No email server dependency in the MVP.
- Web: HttpOnly/Secure/SameSite session cookie. Mobile: bearer token from Better Auth's bearer plugin, stored in `expo-secure-store`.
- Roles: `owner`, `admin`, `cashier`, `mechanic`. Owner is global; other roles belong to one outlet.
- Deny-by-default. Every service checks role + outlet before touching data. Mechanic reads are restricted to assigned labour lines and vehicle history; no financial totals, phone, email, or address.
- Login rate limiting and audit; passwords minimum 12 characters; no password reuse in logs or errors.

### 7. Deployment

```mermaid
graph TD
  Internet["HTTPS"] --> Caddy["Caddy 2 (TLS, reverse proxy)"]
  Caddy --> Web["web: Next.js standalone (Node 24)"]
  Web --> DB[("db: PostgreSQL 17")]
  Web --> Vol[("backups volume")]
  Migrate["migrate: one-shot Drizzle migration"] --> DB
  Web -. depends on .-> Migrate
```

- **Docker Compose** services: `db`, `migrate`, `web`, `caddy`.
- Web image: multi-stage build, Next.js `standalone`, non-root user, Node 24 Alpine.
- `migrate` runs `drizzle-kit migrate` and exits; `web` waits for `service_completed_successfully`.
- Caddy terminates TLS with automatic certificates when `APP_DOMAIN` is set; otherwise the buyer may front it with their own proxy.
- Volumes: `pgdata`, `caddy_data`, `caddy_config`; host bind for `backups` with `0700`.
- Health: `/api/health` checks DB; Compose healthchecks gate startup.
- **No Kubernetes, Redis, message queue, or object storage in the MVP.** Uploads are Excel files parsed in memory; no file retention.

### 8. Documents and printing

- Server-side A4 PDF with **@react-pdf/renderer** (Node runtime).
- Web thermal receipt: print CSS for 58 mm/80 mm via browser dialog.
- Android thermal receipt: ESC/POS text over Bluetooth; PDF/share fallback.
- Receipt content is minimal: outlet header, invoice number, date, customer/vehicle, items, totals, payments, balance, mechanic names, footer. No QR or external link.

### 9. Import, logging, backup

- **ExcelJS** (MIT) parses `.xlsx` in memory. Limits: 10 MB, 5,000 rows per sheet. Official template with `Pelanggan`, `Kendaraan`, `Sparepart` sheets. Validate → preview → atomic commit per sheet. No uploaded file retention; only summary/error metadata.
- **Pino** JSON logs with redaction. No request bodies, cookies, tokens, passwords, phone, or email in logs. No SaaS telemetry.
- `audit_events` is an append-only table for void, override, stock adjustment, price change, user/role change, supplier payment, and import.
- Backup script: `pg_dump -Fc` to a restricted directory, 7 daily + 4 weekly retention, optional `age` encryption, documented restore. No offsite by default; buyer may add S3-compatible storage under their own controller terms.

### 10. Licensing and handover

- Runtime dependencies must be **MIT, Apache-2.0, ISC, BSD, OFL, or PostgreSQL License**.
- No GPL/AGPL/SSPL, Commons Clause, BSL, Elastic License, or commercial runtime assets.
- unDraw illustrations are embedded as static SVG under their custom license: free commercial use, no attribution, no AI/ML training, no redistribution as a pack. Recorded in `THIRD_PARTY_NOTICES.md`.
- Handover neutrality: no local machine paths, vendor/studio names, private registries, personal remotes, or orchestration files in the build/runtime. `.omp/`, `.brief/`, and `orca.yaml` are optional developer aids, gitignored, and never referenced by product code or Docker builds.

## Data model overview

| Table | Purpose | Key columns / notes |
|---|---|---|
| `users`, `sessions`, `accounts`, `verifications` | Better Auth identity | No public signup |
| `outlets` | Business outlets | `code`, `name`, `tax_rate`, `tax_inclusive`, receipt header/footer |
| `outlet_memberships` | Staff → outlet + role | Owner bypasses |
| `mechanics` | Mechanic master | `outlet_id`, optional `user_id`, active |
| `customers` | Customer master | `outlet_id`, normalised phone, `anonymized_at` |
| `vehicles` | Vehicle master | `outlet_id`, `customer_id`, unique `(outlet_id, plate_number)` |
| `parts` | Global catalogue | unique `sku`, cost/selling price, active |
| `inventory_stock` | Per-outlet stock | unique `(outlet_id, part_id)`, on-hand, minimum |
| `stock_movements` | Immutable stock ledger | type, delta, unit cost, reference |
| `service_transactions` | Final service invoice | outlet, customer, vehicle, number, totals, status, payment status, void fields |
| `service_transaction_items` | Labour or part lines | line type, part, qty, price/cost snapshot, mechanic |
| `payments` | Transaction payments | method, amount, reference, tendered/change, void marker |
| `document_sequences` | Per-outlet/month counters | doc type, period, last number |
| `suppliers` | Supplier master | outlet-scoped |
| `purchase_orders`, `purchase_order_lines` | Procurement | status, ordered/received qty |
| `goods_receipts`, `goods_receipt_lines` | Receiving | increases stock |
| `supplier_invoices` | Payable header | PO link, due date, total |
| `supplier_payments` | Payable payments | partial allowed |
| `audit_events` | Append-only audit | actor, outlet, action, entity, metadata |
| `import_jobs` | Import summary | counts, errors, no raw file |
| `idempotency_keys` | Safe retries | key, user, endpoint, request hash, result ref |

Critical invariants:

1. Financial rows are never hard-deleted; void is a state change.
2. `sum(payments where voided_at is null) ≤ service_transactions.total`.
3. Stock on hand equals the sum of movement deltas for the outlet/part.
4. A void reverses stock and payments exactly once; repeat void is rejected.
5. Invoice numbers are unique per outlet and never reused, including voided invoices.
6. Every operational row has `outlet_id`; unique constraints include it.
7. Access to another outlet returns `404`, not `403`.

## API and authorization matrix

| Endpoint group | Owner | Admin | Cashier | Mechanic |
|---|---|---|---|---|
| Outlets, users, settings | full | own outlet read; staff manage | read own | read own |
| Customers, vehicles | all outlets | own outlet | own outlet | name/vehicle only |
| Parts catalogue | full | read | read | read limited |
| Stock | all | own outlet | read own | none |
| Transactions | all | own outlet | create/read own outlet | assigned labour lines |
| Payments | all | own outlet | own outlet | none |
| Void | yes | own outlet | no | no |
| Suppliers, PO, payables | all | own outlet | no | no |
| Reports | all + consolidated | own outlet | own daily read | own labour |
| Imports | all | own outlet (parts: owner only) | no | no |

## Alternatives considered

| Decision | Chosen | Alternatives | Why rejected |
|---|---|---|---|
| Tenancy | Single-tenant per buyer | Multi-tenant SaaS | Auth, isolation, billing, privacy, and handover complexity; buyer wants ownership |
| Repository | Monorepo | Separate web/mobile/API repos | Shared contracts and atomic changes; small team |
| Backend | Next.js full-stack | Separate NestJS/Fastify service | One deployable, one transaction boundary, less ops; API surface is modest |
| API style | REST + Zod | tRPC, GraphQL | Mobile client is non-RSC; REST is easier to document/hand over; no GraphQL complexity |
| Database | PostgreSQL + Drizzle | Prisma + PostgreSQL, MySQL, SQLite | Postgres transactions/constraints; Drizzle is SQL-first, Apache-2.0, no engine binary |
| Auth | Better Auth | Auth.js, Clerk, Supabase Auth | Self-hosted, MIT, credential + bearer support; no SaaS processor |
| Mobile | Expo + gluestack-ui v5 | Bare React Native, RN Paper, NativeBase | Required gluestack; Expo Router/prebuild gives fast iteration; v5 matches shadcn copy-paste model |
| Printing | Android ESC/POS + PDF fallback | iOS in MVP, network-only printer | Buyer chose Android; Bluetooth library is MIT; PDF fallback de-risks |
| Deployment | Docker Compose | Kubernetes, managed PaaS | Single VPS, low ops; K8s overkill |
| Files | In-memory Excel, no object storage | S3/MinIO | No photo/barcode scope; avoids another service and processor |
| Money | `numeric(14,2)` | float, integer cents | Exact decimal, simple IDR reporting; no binary floating error |
| Outlet scoping | App-layer repositories | Postgres RLS | Simpler with one DB role; tests enforce; RLS can be added later |
| Transactions | Final on save + audited void | Draft workflow | Buyer decision; simpler and auditable; corrections are explicit |
| Import | Synchronous, 10 MB/5k rows | Background queue | No queue/Redis; limits keep requests bounded |
| Mobile build | Local Gradle / prebuild | EAS Build | No third-party build processor; handover independence |

## Consequences

**Positive**

- One language and shared contracts reduce drift between web, mobile, and API.
- PostgreSQL constraints and a stock ledger make money/stock errors detectable.
- Single deployable and Compose keep handover and operations understandable.
- Final-on-save + void yields a clean audit trail and avoids draft-state complexity.
- No runtime processors simplifies UU PDP and buyer handover.

**Negative / accepted trade-offs**

- Outlet isolation is enforced in application code, not RLS; a missed scope check is a risk. Mitigation: repository contract + authorization matrix tests.
- No draft editing means correcting a started job requires void + re-create; acceptable for the buyer's workflow.
- Bluetooth printing is Android-only and requires a native build; iOS is deferred.
- NativeWind 5 is a pinned release candidate, and the Android bundle depends on a scoped lightningcss 1.30.1 override; upgrading either requires re-running the mobile export and the web build.
- Synchronous Excel import has hard limits; large historical datasets must be split.
- Single-instance Compose has no high availability; RTO depends on backup/restore discipline.
- Better Auth without email means password resets are admin-managed.

## Follow-ups

1. Generate and commit the initial Drizzle migration from this schema; add a schema diagram in `docs/`.
2. Add an authorization test matrix that exercises every endpoint with all four roles across two outlets.
3. Benchmark transaction finalisation and invoice numbering under 20 concurrent requests.
4. Validate `react-native-thermal-printer` on the reference Android device and document the config plugin.
5. Run a backup/restore drill and record timings in `docs/ops/`.
6. Re-run the license audit in CI and regenerate `THIRD_PARTY_NOTICES.md` at release.
7. Reassess Postgres RLS if the team grows or the threat model changes.
8. Revisit iOS Bluetooth, offline queue, vehicle photos, barcode, and WhatsApp only with explicit buyer funding.
9. Track NativeWind 5 stable and lightningcss compatibility; remove the scoped `@expo/metro-config` override when upstream supports lightningcss 1.33+, then re-run `npm run mobile:export` and the web build.

## References

- [PRD](../product/PRD.md)
- [Personal data inventory](../product/personal-data.md)
- [License inventory](../ops/license-inventory.md)
- [Status](../STATUS.md)
