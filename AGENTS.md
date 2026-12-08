# AGENTS.md — Workshop POS

This is the repository-level stack adapter and operating contract for humans and coding agents. Product decisions live in [docs/product/PRD.md](docs/product/PRD.md); architecture in [docs/adr/0001-stack-and-architecture.md](docs/adr/0001-stack-and-architecture.md); privacy in [docs/product/personal-data.md](docs/product/personal-data.md).

## 1. What this product is

A **single-tenant, buyer-hosted workshop POS** for a car workshop business with multiple isolated outlets.

- Web back office: Next.js + shadcn/ui.
- Android operations app: Expo/React Native + gluestack-ui.
- One **service transaction** combines labour and parts, or either alone. Transactions are final on save; corrections are audited voids.
- Customers/vehicles are outlet-scoped; the parts catalogue is global with stock per outlet.
- Supplier PO, goods receipt, supplier invoice, partial payments, and aging are in scope.
- No work-order status workflow, no booking, no payment gateway, no offline queue, no third-party runtime processors.
- Buyer becomes the Data Controller at handover.

## 2. Stack and versions

| Layer | Technology |
|---|---|
| Monorepo | npm workspaces, committed `package-lock.json`, Node 24 |
| Web | Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, shadcn/ui, Radix, Lucide, Recharts, TanStack Table/Query, react-hook-form, Zod |
| Mobile | Expo SDK 58, Expo Router, React Native 0.88, gluestack-ui v5 (copy-paste), NativeWind 5.0.0-rc.2/Tailwind 4.1.18, Lucide RN, expo-secure-store; Bluetooth/print modules land in WP6 |
| API | Next.js Route Handlers `/api/v1`, REST + JSON, shared Zod contracts |
| Database | PostgreSQL 17, Drizzle ORM/Kit, forward-only SQL migrations |
| Auth | Better Auth, email/password, session cookie (web), bearer token (mobile), no public signup |
| PDF | @react-pdf/renderer (Node runtime) |
| Excel | ExcelJS `.xlsx` |
| Logs | Pino JSON with redaction; no SaaS telemetry |
| Deploy | Docker Compose: `db`, `migrate`, `web`, `caddy` |

NativeWind 5 RC is required by gluestack-ui v5. Root `package.json` pins `@expo/metro-config`'s `lightningcss` to 1.30.1; 1.33.0 fails to parse NativeWind 5 CSS. Web keeps 1.33.0. Do not remove the override without re-running `npm run mobile:export` and the web build.

Do not upgrade a major version, replace a core library, or add a runtime service without an ADR and Founder approval.

## 3. Repository layout

```text
apps/web/                 Next.js UI, route handlers, server services
apps/mobile/              Expo Android app
packages/contracts/       Zod schemas and shared DTOs
packages/domain/          Pure money, tax, numbering, permission logic
packages/config/          Shared TS/ESLint/Prettier presets
docker/                   Compose, Caddyfile, entrypoints
drizzle/                  Committed SQL migrations
scripts/                  backup, restore, bootstrap, license audit
docs/                     PRD, ADR, privacy, ops, status
```

Business logic belongs in `apps/web/src/server/services/` or `packages/domain/`; never in route handlers, React components, or mobile screens.

## 4. Commands (contract)

WP1 establishes these scripts. If a command is missing, implement it before claiming a gate.

| Command | Purpose |
|---|---|
| `npm ci` | Clean install from lockfile |
| `npm run dev` | Run web (and mobile via workspace script) |
| `npm run typecheck` | TypeScript across workspaces |
| `npm run lint` | ESLint across workspaces |
| `npm run format:check` | Prettier check |
| `npm run test` | Unit tests (web/shared) |
| `npm run test:mobile` | Mobile component tests |
| `npm run mobile:prebuild` | Expo prebuild for the Android native project |
| `npm run mobile:android` | Build/run the Android development build |
| `npm run mobile:export` | Android bundle gate; no device or emulator required |
| `npm run test:integration` | DB-backed service tests |
| `npm run test:e2e` | Playwright web E2E |
| `npm run build` | Production web build |
| `npm run db:generate` | Generate Drizzle migration |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed:demo` | Synthetic demo seed (requires explicit flag) |
| `npm run bootstrap:owner` | Create first Owner |
| `npm run license:audit` | Permissive-license gate |
| `npm run ui:guard` | UI-library manifest/raw-control guard |
| `npm run ui:guard:test` | UI-library guard positive/negative fixtures |
| `npm run license:notices` | Regenerate third-party notices |
| `docker compose up -d` | Local/production stack |
| `scripts/backup.sh` / `scripts/restore.sh` | Backup (7 daily + 4 weekly) / distinct-target restore |
| `npm run retention:report` | Read-only retention report; never deletes or anonymises |

Never weaken a gate: no `--no-verify`, no skipped tests, no lowered coverage, no disabled lint/type rules, no widened `any` to make a check pass.

## 5. Non-negotiable invariants

### Money, tax, and time
- IDR amounts: `numeric(14,2)` in PostgreSQL; never float. Quantities: `numeric(14,3)`.
- Tax and rounding are pure functions in `packages/domain` with unit tests. Round half-up at the documented boundary.
- Store `timestamptz`; display `Asia/Jakarta`; format dates `dd MMM yyyy`.
- Invoice numbers are unique per outlet/month, never reused, including voids.

### Outlet isolation and RBAC
- Every operational row carries `outlet_id`.
- Every repository/service call receives an outlet scope derived from the session; Owner may request all outlets.
- Deny-by-default. Forbidden cross-outlet access returns `404`, not `403`.
- Roles: `owner`, `admin`, `cashier`, `mechanic`. Mechanic access is read-only and excludes customer phone/email/address and financial totals.
- Only Owner/Admin may void. Void requires a reason; paid voids require refund method/reference.
- Stock override and stock adjustment require Owner/Admin + reason + audit.

### Transactions and stock
- Transactions are final on save. No draft editing. Additional work is a new transaction.
- Payments are independent of finality; unpaid/partial/paid are valid. Overpayment is rejected.
- Stock uses an immutable `stock_movements` ledger plus `inventory_stock.quantity_on_hand`, updated in one DB transaction.
- Part lines snapshot `unit_cost` at sale time for margin.
- Void reverses stock and payments exactly once; repeat void is idempotent/rejected.
- Use DB transactions for finalisation, void, receiving, and supplier payments.

### API and data
- Validate every request, response, form, and import row with Zod.
- Cursor pagination on lists; no unbounded queries.
- Error envelope: `{ "error": { "code", "message", "details"? } }`.
- `Idempotency-Key` on transaction and payment creation.
- No PII in logs, errors, or audit metadata.
- Migrations are forward-only. Never edit an applied migration. Back up before destructive changes.

## 6. Privacy and data protection

- **Buyer is the Data Controller from handover onward.** The app must not add a hidden processor, telemetry, analytics, error tracking, external LLM call, SMS/WhatsApp gateway, or payment gateway.
- No NIK/KTP, biometrics, selfies, precise geolocation, vehicle photos, or children's data in the MVP.
- Synthetic data only in seeds, tests, fixtures, screenshots, and demos: `example.com` emails, fictional phones/plates. Never copy production data.
- Mobile tokens live in `expo-secure-store`; web sessions use HttpOnly/Secure/SameSite cookies.
- Backups contain personal data: `0700` directory, optional `age` encryption, buyer-controlled offsite.
- Any change that collects, exposes, exports, retains, or transfers personal data must update `docs/product/personal-data.md` and the feature ADR's privacy section before merge.
- Incident runbook: `docs/ops/incident-response.md`. UU PDP breach clock: 3 × 24 hours; the Buyer decides notifications.

## 7. Licensing

- Allowed: MIT, MIT-0, Apache-2.0, ISC, BSD-2/3-Clause, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0, SIL OFL-1.1, PostgreSQL License. SPDX `OR` passes if any alternative is allowed; GPL/AGPL/SSPL-only fails. See ADR-0002 for the WP1 expansion.
- Forbidden: GPL, AGPL, SSPL, Commons Clause, BSL, Elastic License, commercial runtime assets.
- Check the license before adding any dependency. Update `docs/ops/license-inventory.md` and `THIRD_PARTY_NOTICES.md`.
- Assets: unDraw illustrations are vendored for UI use only. No tooling or agent may feed these SVGs to model training, fine-tuning, or dataset creation, and they must not be redistributed as an asset pack. Fonts are self-hosted under OFL. No external CDN.
- Run `npm run license:audit` before release.

## 8. Handover neutrality (strict)

Tracked product files must contain **zero**:

- Absolute local filesystem paths (macOS, Linux, or Windows home directories).
- Developer, vendor, studio, agency, or personal names; personal email addresses; personal GitHub remotes.
- Private registries, internal hostnames, VPN addresses, or company domains.
- Real secrets, API keys, tokens, passwords, `.env` values, database dumps, or real PII.
- Machine-specific IDE/agent configuration referenced by the build or runtime.

Rules:

- `.env.example` contains placeholders only.
- `.omp/`, `.brief/`, `orca.yaml`, and similar orchestration aids are optional developer tools: gitignored, never imported by product code, never referenced by Docker, `package.json`, or build scripts.
- The product name is `Workshop POS` until the Buyer supplies branding. Do not hard-code a Buyer name in source.
- `LICENSE` is proprietary; complete the legal entity at handover.
- Before handover: rotate secrets, remove demo data/accounts, strip personal remotes, regenerate notices, run the restore drill.

## 9. Design and UX

- Web: shadcn/ui, Tailwind 4, light-first + dark, neutral slate + amber accent, Inter, unDraw for empty states/onboarding. Dense but calm admin UI; visible focus; keyboard navigable; WCAG 2.1 AA.
- Mobile: gluestack-ui v5, NativeWind, Android-first, large touch targets, bottom navigation, secure storage, graceful PDF fallback when Bluetooth printing fails.
- Bahasa Indonesia; IDR; `Asia/Jakarta`. Centralised typed message catalog; no scattered hard-coded strings.
- No external fonts, images, analytics, or CDNs.
- Verify UI in a real browser (web) and on a real Android device or emulator (mobile). Screenshots alone are not proof of interaction.

## 10. Testing and definition of done

Minimum for a behavior change:

1. Unit tests for money/tax/numbering/permissions affected.
2. Integration tests for DB transactions, stock, payments, void, receiving, and payables.
3. Playwright E2E for the changed web flow; mobile component test and manual Android check for native printing.
4. `npm run typecheck`, `npm run lint`, `npm run test`, and the narrow integration/E2E suite.
5. `npm run build` for web changes.
6. `npm run license:audit` for dependency changes.
7. Update `docs/STATUS.md` when a WP or user-visible behavior changes.

Do not run the full suite mid-WP; use narrow checks during work and the aggregate gate at the join. A check that was not run after the final edit cannot be reported as passing.

## 11. Workflow and ownership

- `main` is brief-only: do not edit tracked product files there. Use `/new-task` (or the kickoff override) to create an isolated worktree/branch.
- One Work Package per branch/worktree. Do not run `git checkout` or `git switch` inside a worktree.
- Stay inside the paths assigned by the brief. Do not modify unrelated modules, lockfiles, or global UI primitives without approval.
- Update the brief's acceptance criteria with observable evidence; report commands and results, not claims.
- After merge and Founder confirmation, remove the worktree, branch, and task workspace.

## 12. References

- [PRD](docs/product/PRD.md)
- [ADR-0001](docs/adr/0001-stack-and-architecture.md)
- [Personal data](docs/product/personal-data.md)
- [License inventory](docs/ops/license-inventory.md)
- [Incident response](docs/ops/incident-response.md)
- [Backup and restore](docs/ops/backup-restore.md)
- [Retention report](docs/ops/retention.md)
- [Handover pack](docs/handover.md)
- [Status](docs/STATUS.md)
