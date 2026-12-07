# Handover Pack — Workshop POS

| Field      | Value                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product    | Workshop POS (neutral product name; Buyer branding pending)                                                                                                                           |
| Buyer role | **Data Controller** from handover onward                                                                                                                                              |
| Deployment | Single-tenant, Buyer-hosted Docker Compose                                                                                                                                            |
| Status     | WP7 hardening and handover pack; reference-device demo and legal/Buyer decisions remain open                                                                                          |
| License    | Proprietary; copyright transfers to the Buyer under the handover agreement                                                                                                            |
| Related    | [STATUS](STATUS.md), [backup/restore](ops/backup-restore.md), [retention](ops/retention.md), [incident response](ops/incident-response.md), [personal data](product/personal-data.md) |

> This pack is the engineering handover. It is not legal advice and does not claim that open Buyer
> or Founder decisions have been made. Unchecked items below are explicitly open.

## 1. System overview

Workshop POS is a single-tenant point-of-sale for a car workshop with multiple isolated outlets.

- **Web back office** — Next.js 16 App Router, React 19, shadcn/ui; outlet-scoped customers,
  vehicles, staff, parts, purchasing, reports, and settings.
- **Android operations app** — Expo SDK 58 / React Native; cashier till, payments, history,
  Bluetooth Classic ESC/POS printing, server A4 PDF fallback, and a read-only mechanic surface.
- **API** — REST `/api/v1` route handlers with shared Zod contracts and a server service layer.
- **Database** — PostgreSQL 17 with Drizzle ORM and forward-only SQL migrations.
- **Auth** — Better Auth email/password; no public signup; web session cookie, mobile bearer token.
- **Runtime processors** — none by default. No analytics, error tracking, external CDN, external
  LLM, SMS/WhatsApp gateway, payment gateway, or telemetry. Better Auth and Expo telemetry are
  disabled.
- **Isolation** — every operational row carries `outlet_id`; forbidden cross-outlet access returns
  `404`, not `403`. Mechanic access is read-only and excludes customer contact and financial totals.

The Buyer hosts the application and owns the data. The default deployment has no hidden processor.

## 2. Prerequisites

| Area                | Requirement                                                                           |
| ------------------- | ------------------------------------------------------------------------------------- |
| Runtime             | Node.js 24 LTS, npm 11+                                                               |
| Containers          | Docker Engine + Docker Compose v2/v5; `postgres:17-alpine`, `caddy:2-alpine`          |
| Database            | PostgreSQL 17 (or the pinned Compose image)                                           |
| Web                 | A domain for production TLS, or `localhost` with Caddy's internal CA for a local demo |
| Mobile build        | JDK 17, Android SDK/platform tools, an emulator or physical Android device            |
| Backup/restore      | Docker fallback, or PostgreSQL 17 `pg_dump`/`pg_restore`; optional `age`              |
| Accessibility audit | Chrome (for Lighthouse); no runtime dependency is added                               |

## 3. Environment and secrets

Copy `.env.example` to `.env`, replace every placeholder, and restrict the file (`chmod 600`).
Never commit `.env`. `BETTER_AUTH_SECRET` must be at least 32 bytes; rotate it and all bootstrap/
database credentials at handover.

| Variable                                       | Required     | Notes                                                        |
| ---------------------------------------------- | ------------ | ------------------------------------------------------------ |
| `NODE_ENV`                                     | production   | `production` for Compose                                     |
| `TZ`                                           | no           | `Asia/Jakarta`                                               |
| `LOG_LEVEL`                                    | no           | `info`; never `debug` with personal data                     |
| `APP_DOMAIN`                                   | no           | Public host; `localhost` for local Caddy internal TLS        |
| `HTTP_PORT`, `HTTPS_PORT`, `WEB_PORT`          | no           | Host ports; avoid production 80/443 in drills                |
| `POSTGRES_DB`, `POSTGRES_USER`                 | no           | Compose defaults                                             |
| `POSTGRES_PASSWORD`                            | **yes**      | Never commit; Compose fails if absent                        |
| `DATABASE_URL`                                 | **yes**      | Inside Compose the host is `db`; local tools use `localhost` |
| `BETTER_AUTH_SECRET`                           | **yes**      | ≥ 32 bytes; rotate at handover                               |
| `BETTER_AUTH_URL`                              | **yes**      | Public origin; must match browser/mobile origin              |
| `BETTER_AUTH_TRUSTED_ORIGINS`                  | no           | Extra origins, comma-separated; keep production minimal      |
| `SESSION_TTL_DAYS`                             | no           | Default 7                                                    |
| `BOOTSTRAP_OWNER_EMAIL/NAME/PASSWORD`          | one-time     | Remove/rotate after the first Owner                          |
| `SEED_DEMO_DATA`                               | no           | Must be explicitly `true`; production `false`                |
| `SEED_DEMO_STAFF_PASSWORD`                     | demo-only    | Synthetic demo staff password; never production              |
| `NEXT_PUBLIC_DEMO_MODE`                        | no           | `false` except demo                                          |
| `BACKUP_DIR`                                   | no           | Default `./backups`; host directory for dumps                |
| `BACKUP_RETENTION_DAYS`                        | no           | Default 7                                                    |
| `BACKUP_WEEKLY_RETENTION`                      | no           | Default 4                                                    |
| `BACKUP_AGE_RECIPIENT`                         | no           | age public key; optional encryption                          |
| `BACKUP_AGE_IDENTITY`                          | restore-only | age private identity path; never commit                      |
| `RESTORE_DATABASE_URL`                         | drill-only   | Pass inline; never persist in `.env`                         |
| `RETENTION_AS_OF`, `RETENTION_BACKUP_DIR`      | no           | Deterministic report-only output                             |
| `EXPO_PUBLIC_API_URL`                          | mobile build | In `apps/mobile/.env`; HTTPS; no secret                      |
| `NEXT_TELEMETRY_DISABLED`, `EXPO_NO_TELEMETRY` | yes          | `1`; no telemetry                                            |

`.env.example` contains placeholders only. Demo/test/demo documentation uses synthetic names,
`example.com` emails, and fictional phones/plates only.

## 4. Compose deployment

No production deployment was performed during WP7. Validate and run a disposable project first:

```bash
cd <deployment-directory>
cp .env.example .env
# replace placeholders; chmod 600 .env

docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS "http://localhost:${WEB_PORT:-3000}/api/health"
curl -kfsS "https://localhost:${HTTPS_PORT:-443}/api/health"
docker compose ps -a migrate   # one-shot migrator must have exited 0
```

Services are `db`, one-shot `migrate`, `web`, and `caddy`; `tools` is an opt-in profile, not a
runtime service. Caddy uses the public `APP_DOMAIN` for automatic TLS. With `APP_DOMAIN=localhost`
it uses its internal CA; use `-k`/`--ignore-certificate-errors` only for local checks.

`docker compose config` proves interpolation only; `up` proves build and health. Do not use
`down -v` on a stack that holds real data.

## 5. Migrate, bootstrap, and seed

```bash
# Migrations (idempotent, forward-only SQL)
npm run db:migrate
# or, inside Compose, the one-shot `migrate` service runs automatically

# First Owner (one-time)
docker compose --profile tools run --rm -T tools npm run bootstrap:owner

# Synthetic demo data only when explicitly enabled:
docker compose --profile tools run --rm -T \
  -e SEED_DEMO_STAFF_PASSWORD='<demo-only-password>' \
  tools npm run db:seed:demo
```

`SEED_DEMO_DATA=true` is required for demo data; the seed refuses otherwise. Remove demo accounts
and demo data before production use. Never copy production data into a demo, test, screenshot, or
seed.

## 6. Backup and restore

Full procedure, verification SQL, failure modes, and the latest drill evidence:
[docs/ops/backup-restore.md](ops/backup-restore.md).

Summary:

- `scripts/backup.sh` writes a custom-format dump, directory `0700`, file `0600`.
- Default retention is **7 daily + 4 weekly** ISO-week snapshots. Weekly copies live under
  `$BACKUP_DIR/weekly/`; the daily prune is `maxdepth 1` and never touches them.
- Optional `age` encryption; the private identity is Buyer-controlled and offline.
- `scripts/restore.sh <file> --yes` restores only into a distinct `RESTORE_DATABASE_URL`; it
  refuses the live URL or the same database name, and prints only the redacted target database.
- `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error` prevents a partial
  restore from appearing successful.
- RPO target ≤ 24 h; RTO target ≤ 4 h. The measured drill result and timestamp are in the
  backup/restore document.
- WP7 drill (2026-12-07): 96,444-byte dump in 2 s; restore 1 s; full backup→restore→application
  smoke 9 s; 11-row fingerprint diff empty; all five invariants `0`; local PostgreSQL 17
  `pg_dump`/`pg_restore` path also passed (1 s each, identical fingerprint); weekly 4-file pruning
  and the age command path were exercised with deterministic test doubles.

## 7. Health, monitoring, and logs

- Health: `GET /api/health` returns `200` with `{ data: { status: "ok", database: "ok" } }`; a
  database outage returns `503` with a generic error envelope.
- Container health: Compose health checks for `db` and `web`; `migrate` is one-shot.
- Logs: Pino JSON with redaction for cookies, authorization headers, passwords, tokens, phone, and
  email; no request bodies. Client errors are generic; no stack traces, SQL, secrets, or personal
  data.
- Telemetry: none. Better Auth, Next.js, and Expo telemetry are disabled. No error tracker or
  external CDN.
- Log retention and host log rotation are Buyer operations; keep logs `0600` and preserve them
  during an incident.

## 8. Incident response and retention

- Incident runbook: [docs/ops/incident-response.md](ops/incident-response.md). UU PDP notification
  clock: **3 × 24 hours**; the Buyer, as Controller, decides and notifies.
- Retention is **report-only** at handover: `npm run retention:report` counts records past the
  proposed cutoffs and backup files. It is read-only, idempotent, and never deletes or anonymises.
- Schedule it with host cron or a systemd timer using the existing Compose `tools` profile; no new
  service. See [docs/ops/retention.md](ops/retention.md).
- Actual deletion/anonymisation awaits **Buyer legal confirmation**. The report is evidence, not a
  deletion claim.

## 9. Demo script

Use synthetic data only. The Founder/operator runs this on the reference deployment.

1. **Login and outlet** — sign in as the demo Owner; select an outlet; confirm the outlet name and
   currency/locale (IDR, `Asia/Jakarta`).
2. **Cashier transaction** — create a service transaction with a customer, vehicle, and five lines
   (labour and parts); save. The transaction is final; there is no draft/edit state.
3. **Payment** — record a partial payment (DP), then settle; try an overpayment and confirm it is
   rejected. Confirm invoice numbering and payment history.
4. **Receipt** — print 58 mm and 80 mm thermal receipts from the web; produce the A4 PDF; show the
   Android ESC/POS print and the PDF/share fallback.
5. **Purchasing and aging** — create/receive a supplier PO, issue a supplier invoice, record a
   partial supplier payment, and show the aging buckets.
6. **Reports** — open daily sales, revenue by method/type, mechanic workload, stock, payables aging,
   and void log; export one `.xlsx` and confirm formula-injection safety.
7. **Mechanic view** — sign in as a demo mechanic; confirm assigned labour rows and vehicle history,
   with no customer phone/email/address and no financial totals.
8. **Backup/restore** — run `scripts/backup.sh`, restore into a fresh disposable database, and show
   the fingerprint/invariant checks. Never restore over the demo/live database.
9. **Reference-device checklist** — complete §10 on the physical device and printers.

## 10. Reference-device checklist (Founder-run, not CI)

- [ ] Reference Android tablet; paired Bluetooth Classic SPP ESC/POS 58 mm and 80 mm printers; paper.
- [ ] `npm run mobile:prebuild`; `:app:assembleDebug`; install the development build;
      `EXPO_PUBLIC_API_URL` uses HTTPS and the server trusts the device origin.
- [ ] Login → outlet picker → till.
- [ ] SC-02: trained cashier creates a five-line transaction in ≤ 2 minutes (record start/end).
- [ ] Payment: cash, transfer, static QRIS, debit/credit EDC; overpayment rejected; DP + settlement.
- [ ] Receipt: 58 mm and 80 mm print; header/footer; paper-out; printer disconnect; reconnect;
      PDF/share fallback.
- [ ] Mechanic: own assigned labour rows and vehicle history; no totals/contact/other mechanics.
- [ ] Session expiry/401 clears the token and returns to login exactly once; no retry loop.
- [ ] Sign-off: name/role/date/device/printer models/firmware; attach to the private handover pack.
- [ ] CI must not claim physical print, paper-out, disconnect, or SC-02; only the Founder sign-off
      does.

## 11. Known limitations

- Single-instance deployment; no high availability, clustering, or automatic failover.
- Android-only Bluetooth printing; iOS is deferred. Printing requires a paired Bluetooth Classic
  SPP ESC/POS printer at 58 or 80 mm; no paper sensor.
- The reference-device demo, physical printing, paper-out/disconnect, and SC-02 sign-off remain
  Founder gates until performed.
- Synchronous Excel import is limited to 10 MB / 5,000 rows per sheet and has no separate import
  throttle (file/row bounds only).
- No email server; password resets are admin-managed. No customer self-service portal.
- Base OS includes separate GPL/LGPL programs under their own licenses; application dependencies
  remain permissive-only. See the license inventory boundary note.
- Optional `@img/sharp-libvips-*` (LGPL-3.0-or-later) and build-time `lightningcss` (MPL-2.0) are
  outside the permissive allowlist but are excluded from the distributed web/mobile runtime
  bundles; the release audit passes.
- No CSP is set by the application or Caddy. Existing headers include HSTS, `nosniff`,
  `X-Frame-Options`, referrer policy, and permissions policy. A CSP requires a reviewed policy and
  is an open hardening item; do not add a weak checkbox.
- Retention staff/mechanic and audit-link counts are proxies; see the retention document.
- NativeWind 5.0.0-rc.2 and the `lightningcss` 1.30.1 mobile override are pinned; do not remove
  without re-running `npm run mobile:export`.

## 12. Open Buyer/Founder decisions

| #   | Decision                                                                       | Owner         | Default until decided                                       |
| --- | ------------------------------------------------------------------------------ | ------------- | ----------------------------------------------------------- |
| 1   | Legal entity and copyright line in `LICENSE`                                   | Buyer/Founder | Neutral proprietary notice                                  |
| 2   | Confirm retention: 10 years financial, 5 years customer contact, 2 years audit | Buyer legal   | Report-only job; no deletion                                |
| 3   | Buyer branding: name, logo, accent, receipt header/footer                      | Buyer         | `Workshop POS`, neutral amber tokens                        |
| 4   | Domain, TLS, hosting provider, offsite backup                                  | Buyer         | Caddy automatic TLS if a domain is supplied; no offsite     |
| 5   | iOS Bluetooth funding                                                          | Buyer         | Android only                                                |
| 6   | Formal DPIA                                                                    | Buyer legal   | Screening finds no high-risk trigger                        |
| 7   | Permission matrix and cashier discount cap                                     | Founder/Buyer | Matrix in PRD; cashier cap 5% with reason                   |
| 8   | Base image policy: Alpine OS components vs stricter minimal base               | Buyer/ops     | Alpine with documented OS boundary                          |
| 9   | Buyer legal name in docs/notices                                               | Buyer         | Neutral, unnamed Buyer                                      |
| 10  | Optional v1.1 scope: vehicle photos, barcode, automated reminders              | Buyer/Founder | Excluded from MVP                                           |
| 11  | Ratify ADR-0002 (NativeWind 5 RC/lightningcss pin and allowlist expansion)     | Founder       | Implemented and documented                                  |
| 12  | Repository/remote ownership transfer                                           | Founder       | Personal remote remains until a Buyer-controlled URL exists |

## 13. Support boundaries

- **Engineering** — application defects, migration/drill procedure, backup/restore scripts,
  documentation, and reproducible build issues.
- **Buyer operations** — hosting, VPS hardening, DNS/TLS, storage, offsite backup, OS patching, log
  rotation, and access management.
- **Buyer legal/privacy** — lawful bases, retention confirmation, DPIA, data-subject requests,
  breach notification, and processor agreements.
- **Founder** — reference-device demo/sign-off, repository/remote transfer, and the open decisions
  above.
- Do not send production personal data, database dumps, secrets, or tokens in support channels.
  Reproduce with synthetic data and share logs with redaction.

## 14. Handover acceptance

Evidence lives in [STATUS](STATUS.md), [backup/restore](ops/backup-restore.md), the generated
notices, [security review](ops/security-review.md), and [accessibility audit](ops/accessibility-audit.md).
Dependency risk: `npm audit --omit=dev` reports high/critical `0` and 30 moderate advisories,
documented with exposure/mitigation in the security review; no high/critical is accepted.

- [x] Aggregate gate `sh scripts/check.sh` green after the final edit (QA-2: 120 unit, 73 mobile, 105 integration, 35 Playwright, build, license + fixtures, Android export).
- [x] Backup/restore drill timed and verified; fingerprint/invariant diff empty; RPO/RTO recorded.
- [x] Compose `config`, `up`, migrate, health, bootstrap, and demo seed observed on `wp7-drill`.
- [x] License audit + fixtures green; generated notices present and linked (commit is Lead's).
- [x] Lighthouse accessibility ≥ 90 on core screens (8/8; dashboard/reports 0.98, others 1.00) and
      manual keyboard/focus/labels/tables/dialog/reflow checks recorded in the accessibility audit.
      Not full WCAG conformance: dark-mode contrast, screen-reader walkthrough, 320 px/400%, and the
      dashboard/reports `heading-order` residual remain open; Lighthouse was not rerun after the
      CSS-only dashboard reflow fix. Dashboard 390 reflow defect fixed and rechecked.
- [x] Cross-outlet/RBAC matrix and PII/log/audit review green; evidence in the security review.
- [x] Zero local paths, vendor/studio names, personal emails, private registries, secrets, or
      real personal data in tracked files. Tracked-file scans were clean on 2026-12-07; the personal
      `origin` remote remains a Founder action (see §12).
- [x] `.omp/`, `.brief/`, `orca.yaml`, backups, exports, and `android/` ignored and absent from the
      build/runtime (no tracked paths).
- [ ] Demo data/accounts removed from production; secrets rotated; signing keys transferred.
- [ ] Reference-device checklist signed by the Founder (physical print/paper-out/disconnect/SC-02).
- [ ] Buyer/legal retention and license decisions recorded.
- [ ] Repository/remote ownership transferred under Buyer control.

Unchecked items are open, not implied complete.
