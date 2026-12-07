# Personal Data Inventory — Workshop POS

| Field | Value |
|---|---|
| Status | Engineering inventory for MVP; Buyer/legal confirmation required |
| Date | 2026-12-06 |
| Controller before handover | Seller/Founder for synthetic demo data only |
| Controller from handover onward | **Buyer** |
| Processor | None by default; Buyer hosts the application |
| Related | [PRD](PRD.md), [ADR-0001](../adr/0001-stack-and-architecture.md), [incident response](../ops/incident-response.md) |

> **Disclaimer.** This document is an engineering inventory and risk review, **not legal advice and not a compliance claim**. Lawful bases, processor agreements, DPO applicability, and statutory retention must be confirmed by the Controller's legal counsel. The proposed retention below is a product default, not a legal conclusion.

## 1. Data inventory and minimisation

The system processes personal data of workshop staff, customers, vehicle owners, mechanics, and supplier contacts. It deliberately does **not** collect NIK/KTP, biometrics, selfies, precise geolocation, children's data, or vehicle photos.

| # | Data category | Fields | Purpose | Proposed lawful basis | Storage and region | Access roles | Proposed retention | External recipients |
|---|---|---|---|---|---|---|---|---|
| 1 | Owner/staff account | Name, email, password hash, session record (token, IP address/user agent, expiry), role, outlet | Authentication, authorization, audit | Contract performance; legitimate interest (security) | PostgreSQL on Buyer-hosted VPS (region chosen by Buyer) | Owner; Admin for own-outlet staff | Active + 2 years after deactivation for audit | None |
| 2 | Customer contact | Name, phone, email (optional), address (optional), notes | Service delivery, contact, history | Contract performance | PostgreSQL on Buyer VPS | Owner, Admin, Cashier; Mechanic sees name only | Contact fields anonymised after 5 years without a transaction; financial records remain 10 years | None |
| 3 | Vehicle and service | Plate number, make, model, year, VIN, engine number, colour, odometer, complaint/notes, service lines, mechanic | Service history, warranty, safety, reporting | Contract performance; legitimate interest (service history) | PostgreSQL on Buyer VPS | Owner, Admin, Cashier; Mechanic sees assigned lines | Vehicle identifiers retained with financial records up to 10 years, then anonymised; plate/VIN masked when no longer needed | None |
| 4 | Transaction and payment | Invoice number, items, amounts, discounts, tax, payment method, reference, cash tendered/change, void reason, refund reference | Sales, tax/accounting, dispute resolution, audit | Contract performance; legal obligation (tax/accounting); legitimate interest (fraud prevention) | PostgreSQL on Buyer VPS | Owner, Admin, Cashier; Mechanic no financial totals | 10 years for tax/accounting; then anonymise or delete per Buyer policy | None |
| 5 | Mechanic master | Name, phone (optional), active status, optional user link | Work assignment, workload reporting | Contract performance; legitimate interest | PostgreSQL on Buyer VPS | Owner, Admin; Mechanic sees own record | Active + 2 years after deactivation | None |
| 6 | Supplier contact | Company, contact name, phone, email, address, invoice/payment data | Procurement, payables, tax | Contract performance; legal obligation | PostgreSQL on Buyer VPS | Owner, Admin | 10 years for payables/tax | None |
| 7 | Audit and security | Actor ID, outlet, action, entity, timestamp, non-PII metadata, IP (optional, truncated) | Security, fraud investigation, accountability | Legitimate interest (security); legal obligation where applicable | PostgreSQL on Buyer VPS | Owner; Admin read own outlet; no PII payloads | 2 years, unless linked to a financial record that must be kept 10 years | None |
| 8 | Excel import | Rows from the uploaded `.xlsx` (customer, vehicle, part) | Onboarding | Contract performance | Parsed in application memory; not retained as a file | Owner/Admin performing import | Raw file discarded after processing; summary/error metadata 90 days | None |
| 9 | Backups | Encrypted or permission-restricted database dump containing categories 1–7 | Disaster recovery | Legitimate interest (availability/security); legal obligation where applicable | Buyer-controlled backup volume; optional Buyer-configured offsite | Owner/operations | 7 daily + 4 weekly; expired automatically | None by default; Buyer may add an offsite processor |
| 10 | Demo/seed data | Synthetic names, `example.com` emails, fictional phones, plates, parts, transactions | Sales demo and QA | Not personal data if synthetic | PostgreSQL on demo VPS | Demo users | Deleted or reset per demo cycle | None |

**Minimisation rules.**

- No NIK/KTP, biometrics, selfies, geolocation, children's data, or vehicle photos in the MVP.
- Customer email and address are optional; phone is the operational key.
- Mechanic access hides customer phone, email, address, and financial totals.
- Free-text notes carry a UI warning: do not enter identity numbers, payment card data, or unrelated personal data.
- Export and report fields are limited to what the report needs.
- Import templates reject unknown columns and do not evaluate formulas.

## 2. Lawful basis and purpose limitation

| Processing | Proposed basis | Notes / open question |
|---|---|---|
| Staff account and access control | Contract performance; legitimate interest (security) | Employment/contract terms to be confirmed by Buyer |
| Customer contact and service history | Contract performance | Customer relationship is with the workshop |
| Transaction, invoice, tax, payment records | Legal obligation (accounting/tax); contract performance | Retention period to be confirmed by Buyer's counsel |
| Supplier payables | Contract performance; legal obligation | |
| Security logs and audit | Legitimate interest (fraud/security) | Conduct a balancing assessment; retain minimum |
| Demo data | Not applicable (synthetic) | No real personal data |

New fields must not be repurposed for marketing, profiling, analytics, or AI training without explicit notice and a new lawful-basis decision. The MVP has no marketing or analytics features.

## 3. Data subject rights and retention

Supported today through Owner/Admin workflows:

- **Access** — search customer/vehicle and view transaction history for the outlet.
- **Correction** — edit customer/vehicle master data; financial documents are immutable and corrected by void + re-issue.
- **Export** — export the customer's transaction history and master data to `.xlsx` on request.
- **Anonymisation** — replace customer name, phone, email, address, and notes with non-identifying values while retaining the financial record; record `anonymized_at` and the actor.
- **Deletion** — where no legal retention applies, delete/anonymise; financial records are retained for the statutory period and then anonymised.
- **Consent withdrawal** — the MVP does not rely on consent for core processing; if a Buyer adds consent-based processing, it must add a withdrawal path.

There is **no customer self-service portal** in the MVP. The Buyer publishes a contact channel and handles requests; the application provides the operator tools. Response deadlines and identity-verification procedure are the Buyer's legal responsibility.

**Retention default (proposed, Buyer/legal must confirm):**

1. Transaction, invoice, payment, supplier payable: **10 years**.
2. Customer contact fields: anonymised after **5 years** with no transaction.
3. Vehicle plate/VIN: retained with the financial record up to **10 years**, then masked/anonymised.
4. Staff/mechanic account: active + **2 years** after deactivation.
5. Audit/security events: **2 years**, unless part of a financial record retained 10 years.
6. Import summary/errors: **90 days**; raw file is never persisted.
7. Backups: **7 daily + 4 weekly**, then expired.

**Implemented retention job (report-only).** `npm run retention:report` runs an idempotent, read-only report over the schema and the backup directory. It opens a dedicated PostgreSQL client with `default_transaction_read_only=on` and an explicit `BEGIN TRANSACTION READ ONLY`, issues SELECT statements only, and never deletes, anonymises, updates, inserts, or mutates invoices, payments, stock ledger, or audit rows. The report counts records older than the proposed cutoffs in §3 (financial 10 years, customer contact 5 years without a transaction, vehicle identifiers 10 years, staff/mechanic 2 years, audit 2 years unless linked to a retained financial record, import summaries 90 days) plus backup files (7 daily + 4 weekly). It prints counts only — never names, identifiers, record values, filenames, paths, or connection details — as one JSON object, or a short text table with `--text`.

`RETENTION_AS_OF` / `--as-of` fixes the reference instant for reproducible reports, and `RETENTION_BACKUP_DIR` / `--backup-dir` sets the backup directory (default `BACKUP_DIR`, then `./backups`; a missing directory is a warning and is never created). Exit `0` means the report ran even when counts are non-zero; `1` is a connection/query/config failure; `2` is a usage error. Schedule it with host cron or a systemd timer using the existing Compose `tools` profile — no new service, no telemetry, and no processor. The command is safe to run repeatedly and is the only retention action enabled at handover.

**Deletion and anonymisation remain disabled pending Buyer legal confirmation.** The report is evidence for that decision, not a deletion claim. No records are removed or anonymised by the job.

## 4. Security, encryption, and log hygiene

| Control | Implementation |
|---|---|
| Password storage | Better Auth password hashing; never plaintext or reversible |
| Session/token | Web HttpOnly/Secure/SameSite cookie; mobile bearer token in OS secure storage (`expo-secure-store`) |
| Transport | TLS via Caddy; HSTS; secure headers |
| Authorization | Deny-by-default RBAC; server-side outlet scope on every query; forbidden cross-outlet access returns `404` |
| Tenant/outlet isolation | `outlet_id` on all operational tables; unique constraints include it; authorization matrix tests |
| Logs | Structured JSON; redact cookies, authorization headers, passwords, tokens, phone, email; no request bodies |
| Errors | Generic client errors; no stack traces, SQL, secrets, or PII |
| Audit | Append-only `audit_events` for void, override, stock adjustment, price change, user/role change, supplier payment, import |
| Backups | Directory `0700`; optional `age` encryption; restore tested; offsite only if Buyer configures it |
| Rate limiting | Auth/login requests rate-limited (20 per 60 s); no separate import throttle — imports are bounded by 10 MB / 5,000 rows per sheet; audit without credentials |
| Excel safety | Size/row limits; no formula evaluation; exports escape leading `=`, `+`, `-`, `@` to prevent formula injection |
| Dependency security | Lockfile; permissive-license audit; vulnerability scan before release; no postinstall scripts from untrusted packages |
| Secrets | `.env` only; no secrets in git; rotate at handover; `BETTER_AUTH_SECRET` ≥ 32 bytes |

**Prohibited in logs and error responses:** passwords, OTPs, session tokens, bearer tokens, full phone numbers, emails, raw import rows, raw webhook payloads (none in MVP), and database connection strings.

## 5. High-risk processing and DPIA screening (Pasal 34)

| Trigger | Present? | Notes |
|---|---|---|
| Precise geolocation | No | No location permission; no tracking |
| Biometrics / selfie / face | No | Not collected |
| NIK/KTP or other national ID | No | Explicitly out of scope |
| Children's data | No | Workshop customers are adults; no child profiles |
| Large-scale profiling/monitoring | No | Operational reporting only; no behavioural profiling |
| Sensitive health data | No | Vehicle condition only; no customer health data |
| Vehicle photos | No | Deferred; would require a privacy review if added |

**Conclusion:** no high-risk processing trigger is present in the MVP. A DPIA is not required by this screening, but the Buyer/legal counsel makes the final determination. Reassess before adding photos, biometrics, geolocation, telematics, AI/ML, or large-scale monitoring.

## 6. Data Protection Officer (DPO) thresholds

The MVP is a single-business operational system, not large-scale systematic monitoring. A DPO is not indicated by this inventory. The Buyer must assess its own scale, obligations, and any group-level DPO appointment. If the Buyer operates many outlets or adds profiling, reassess.

## 7. Cross-border transfer and third-party recipients (Pasal 56)

**Default: zero hidden processors.**

| Component | Data exposure | Region | Notes |
|---|---|---|---|
| Buyer-hosted VPS + PostgreSQL | All application data | Buyer-selected region | Buyer is Controller; hosting contract is Buyer's |
| Caddy + Let's Encrypt (optional) | Domain name and TLS metadata | Global ACME | No application personal data; disable if Buyer uses its own certificate |
| Docker Hub / npm registry | Build-time only | Global | No runtime personal data; pin versions and audit licenses |
| Browser | Renders data | User device | No third-party scripts, fonts, analytics, or CDNs |
| Android app | Local session token in SecureStore | User device | No push, analytics, crash reporting, or ads |
| Google Play (optional distribution) | App distribution metadata | Global | Buyer decision; assess as a distributor/processor |
| Offsite backup (optional) | Encrypted backup | Buyer-selected | Buyer must record the processor and transfer basis |

No real personal data is sent to foreign SaaS telemetry, error tracking, public LLM endpoints, or analytics. Any new integration requires an explicit Controller decision recorded here and in the relevant ADR before implementation.

## 8. Breach and incident response readiness (Pasal 46)

- Runbook: [incident-response.md](../ops/incident-response.md).
- UU PDP notification clock: **3 × 24 hours** to the authority and affected data subjects, as applicable. The Buyer, as Controller, decides and notifies; the engineering team assists with containment, evidence, and affected-subject scoping.
- Audit and access logs contain actor/request IDs, timestamps, outlet, and action — enough to scope an incident without raw secrets or PII.
- Evidence preservation: do not delete logs or database rows during an incident; snapshot the database and relevant logs.
- Contact list: Buyer fills controller contact, DPO (if any), hosting provider, and legal counsel in the private handover pack — never in this tracked file.

## 9. Accountability and handover rules

1. **Buyer becomes the Data Controller from handover onward.** Before handover, the seller processes only synthetic demo data. If the seller processes real Buyer data during migration, a written processor agreement is required.
2. **Zero hidden processors.** The default deployment has no runtime third-party processor. Any optional processor (offsite backup, Google Play, SMTP) is Buyer-configured and must be recorded in this inventory.
3. **Synthetic-only test and seed data.** Seeds use `example.com` emails and fictional phone numbers/plates. Real production data must never be copied into development, demo, screenshots, or tests.
4. **Handover actions:**
   - Rotate `BETTER_AUTH_SECRET`, database passwords, and any bootstrap credentials.
   - Remove demo data and demo accounts from production.
   - Transfer the database, backups, and deployment ownership to the Buyer.
   - Provide this inventory, the incident runbook, the retention configuration, and the license notices.
   - Confirm the Buyer's retention policy and lawful bases with legal counsel.
   - Record any optional processors the Buyer enables.
5. **Change control.** Any change that collects, exposes, exports, retains, or transfers personal data must update this document and the feature ADR's privacy section before merge.

> **Disclaimer (repeated).** This is an engineering inventory, not legal advice and not a compliance claim.
