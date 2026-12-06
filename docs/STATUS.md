# Project Status — Workshop POS

| Field | Value |
|---|---|
| Date | 2026-12-06 |
| Phase | Founding docs complete; no application code yet |
| Next gate | WP1 — Foundation scaffold |
| Buyer | Prospective workshop business; demo first, purchase optional |
| License | Proprietary; copyright transfers to Buyer at handover |
| Deployment | Single-tenant Docker Compose |

## 1. Current state

- Repository contains only founding documentation, `.env.example`, `.gitignore`, and the proprietary `LICENSE`.
- No application code, database migration, or container image exists yet.
- Discovery decisions are locked (below). Any change requires a new ADR or an explicit Founder decision.
- The first implementation Work Package is defined in `.brief/wp1-foundation.md` (local, gitignored).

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
| WP1 | Monorepo, tooling, Docker Compose, DB schema/migrations, auth shell, health, seed skeleton | Next | `npm ci`, typecheck, lint, tests, build, Compose up, login, outlet-scope test |
| WP2 | Outlets/users, customers, vehicles, mechanics, parts, stock, Excel import | Planned | Import 1,000 rows; isolation matrix passes |
| WP3 | Service transactions, labour/parts lines, payments, receipt PDF/print, void, history | Planned | Four transaction shapes; stock/void reconciliation |
| WP4 | Suppliers, PO, receiving, supplier invoices, payments, aging | Planned | Partial receive + partial payment reconcile |
| WP5 | Web reports and exports | Planned | Sales/payments variance 0; formula-injection-safe exports |
| WP6 | Android app: auth, transaction creation, history, Bluetooth printing | Planned | Demo on reference device; PDF fallback |
| WP7 | Hardening, E2E, backup/restore drill, privacy review, license audit, handover pack | Planned | All success criteria; restore ≤ 30 min; zero violations |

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

## 6. Handover readiness checklist

- [ ] `LICENSE` carries the Buyer's legal entity and transfer terms.
- [ ] Zero local paths, vendor/studio names, personal remotes, private registries, or secrets in tracked files.
- [ ] `.omp/`, `.brief/`, `orca.yaml` are gitignored and absent from build/runtime.
- [ ] `.env.example` uses placeholders only; production `.env` is not committed.
- [ ] `BETTER_AUTH_SECRET`, database passwords, bootstrap credentials, and mobile signing keys rotated/transferred.
- [ ] Demo data and demo accounts removed from production; seed refuses without the explicit flag.
- [ ] No real personal data in seeds, tests, fixtures, screenshots, or docs.
- [ ] `docs/product/personal-data.md` records Buyer as Controller and any optional processors.
- [ ] Retention policy confirmed and the retention job enabled.
- [ ] Backup/restore drill completed and timed; backup directory `0700`; offsite decision recorded.
- [ ] `THIRD_PARTY_NOTICES.md` regenerated from the lockfile; license audit green.
- [ ] PRD, ADR, STATUS, README, AGENTS.md current.
- [ ] Cross-outlet authorization matrix green; mechanic PII restrictions green.
- [ ] Mobile build reproducible locally; signing keys and build instructions handed over.
- [ ] Domain, DNS, TLS, and repository ownership transferred or re-created under Buyer control.

## 7. Known limitations

- No application code yet; all commands in this document are targets until WP1.
- Single-instance deployment; no high availability.
- Android-only Bluetooth printing; iOS deferred.
- Synchronous Excel import limited to 10 MB / 5,000 rows per sheet.
- No email server: password resets are admin-managed.
- No customer self-service portal; data-subject requests are operator-handled.
- Base OS contains separate GPL/LGPL programs under their own licenses; application dependencies remain permissive-only. See the license inventory boundary note.

## 8. Next action

Execute WP1 from `.brief/wp1-foundation.md` in an isolated worktree:

```text
/new-task .brief/wp1-foundation.md
```
