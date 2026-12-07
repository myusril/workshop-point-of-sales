# Security and Privacy Review — Workshop POS

| Field | Value |
|---|---|
| Status | WP7 engineering review; not legal advice, not a compliance certification |
| Date | 2026-12-07 |
| Branch | `feat/wp7-hardening-handover` (pre-merge) |
| Scope | Web/API, RBAC, outlet isolation, PII/log/audit, secrets/neutrality, headers/rate limits, dependency risk |
| Result | **PASS** for the tested controls; high/critical runtime advisories `0`; **30 moderate** notes documented below |
| Related | [Personal data](../product/personal-data.md), [incident response](incident-response.md), [license inventory](license-inventory.md), [handover](../handover.md) |

> This review records observed engineering evidence. Lawful bases, retention/deletion policy, DPIA
> applicability, and incident notification remain Buyer/legal decisions.

## 1. RBAC and outlet isolation

- Deny-by-default server-side RBAC; every operational query receives an outlet scope from the
  session. Owner may request all outlets; Admin/Cashier/Mechanic are outlet-scoped.
- Forbidden cross-outlet reads return `404`, not `403`. Mechanic access is read-only and excludes
  customer phone/email/address and financial totals.
- WP7 aggregate integration run: **105/105** tests, including the RBAC/outlet matrix; Playwright
  **35/35**, including cashier and mechanic guards.

| Surface | Owner | Admin (own outlet) | Cashier (own outlet) | Mechanic (own outlet) |
|---|---|---|---|---|
| Outlets/settings | all; update | own read; no owner-only settings | no | no |
| Staff/memberships | all | own; no admin promotion | no | no |
| Customers/vehicles | all | own CRUD | own CRUD | name-only read; no contact/address; no write |
| Parts/stock | global/own; adjust | own read; adjust | read; no adjust | no stock/financials |
| Transactions | all | own create/read/void | own create/read/pay/receipt; no void | assigned labour only; no totals/list |
| Suppliers/PO/receiving/invoices/payments/aging | all | own | no | no |
| Reports | consolidated | own allowed reports | daily sales only | self workload only |
| Audit | all | own read | no | no |

Evidence includes `apps/web/test/integration/foundation.integration.test.ts`,
`wp2-customers-vehicles`, `wp2-outlets-staff`, `wp2-parts-stock`, `wp3-transactions`,
`wp3-receipts`, `wp4-*`, `wp5-reports`, and the E2E cashier/mechanic guards.

## 2. PII, logs, and audit

- No raw customer/supplier email, phone, address, plate, VIN, token, or password in audit metadata.
  Audit events carry actor/outlet/action/entity/timestamp plus non-PII metadata (IDs, amounts,
  reason codes, counts).
- Pino JSON redaction covers authorization/cookie/password/token/email/phone; request bodies are not
  logged; no ad-hoc `console.*` in server paths.
- API errors use the generic `ApiError` envelope; no stack traces, SQL, connection strings, or
  secrets in client responses.
- Mechanic projections and reports exclude contact fields and financial totals; verified by
  integration and E2E tests.
- Synthetic-only seeds/tests/demo: `example.com`, fictional phones/plates; no real data.

## 3. Secrets, paths, and handover neutrality

- Tracked-file scans for `/Users/`, home paths, personal emails, secret prefixes/private keys, and
  tracked `.env`/key/dump files returned clean.
- `.env.example` contains placeholders only; no `.env` is tracked. `BETTER_AUTH_SECRET` must be
  ≥32 bytes and is rotated at handover.
- `.brief/`, `.omp/`, `orca.yaml`, `backups/`, `apps/mobile/android/`, and exports are gitignored
  and absent from build/runtime paths; no tracked references from product code, Docker, or npm
  scripts.
- The personal `origin` remote in `.git/config` is **not** a tracked leak; repository/remote
  ownership transfer remains a Founder action before handover.
- No analytics, error tracker, external CDN, SMS/WhatsApp gateway, payment gateway, external LLM, or
  telemetry. Better Auth, Next.js, and Expo telemetry are disabled.

## 4. Headers, rate limits, and idempotency

- Caddy/Next set HSTS, `X-Content-Type-Options: nosniff`, frame protection, referrer policy, and
  permissions policy. **No CSP is configured**; this is recorded as a known hardening item, not
  claimed as done. A weak `unsafe-inline` checkbox was not added.
- Login/auth requests are rate-limited (20 per 60 s) with lockout/backoff; import is Owner/Admin-only
  and bounded to 10 MB / 5,000 rows per sheet, with **no separate import throttle** (documented; a
  dedicated throttle is deferred until abuse evidence exists).
- Transaction and payment creation enforce `Idempotency-Key`; replay/duplicate behavior is covered
  by integration tests.
- Backups are `0700` directory/`0600` file, optional `age` encryption, Buyer-controlled key custody;
  offsite is not enabled by default.

## 5. Dependency risk (`npm audit --omit=dev`)

Command: `npm audit --omit=dev --json` on 2026-12-07. Result: **high 0, critical 0, moderate 30**
(npm exits `1` when any advisory exists; that is expected and not a gate waiver).

| Direct package | Scope | Exposure / mitigation |
|---|---|---|
| `exceljs` (with `uuid`/`archiver` transitives) | Runtime web export/import | Advisory concerns buffer/archive edge cases; the app never passes untrusted buffers to UUID v3/v5 APIs, imports are memory-only and bounded (10 MB / 5,000 rows), exports have bounded ranges/rows and formula-injection escaping. Monitor for a patched release. |
| `expo` / Expo CLI transitive | Mobile runtime/build tooling | Moderate advisories are in build/dev tooling paths; the shipped Android bundle contains the app runtime, not the CLI. No high/critical. Re-evaluate on the next Expo patch release. |
| `drizzle-kit` | Dev-only migration tooling | Not in the production runtime image; no request path. |
| `jest` / test tooling | Dev-only tests | Not shipped; no runtime exposure. |

No high/critical advisory is accepted. The 30 moderate advisories are recorded here for the Buyer
and must be re-audited before release; a forced major upgrade is not applied in WP7.

## 6. Residual and open items

1. **Personal remote transfer** — Founder action before handover.
2. **CSP** — deferred; no weak policy added.
3. **Import throttle** — bounded input, no dedicated throttle; revisit if abuse is observed.
4. **Real `age` ciphertext drill** — wiring/guards tested with a deterministic test double; real
   ciphertext/key custody must be exercised on the Buyer/drill host with an offline identity.
5. **Moderate advisories** — 30 recorded; re-audit each release; no high/critical.
6. **Buyer legal** — retention/deletion, DPIA, lawful bases, processor agreements, breach
   notification.
7. **Reference device** — physical 58/80 print, paper-out/disconnect, SC-02, sign-off remain
   Founder-run and are not claimed by CI.
