# PRD — Workshop POS

| Field | Value |
|---|---|
| Status | Accepted for MVP — founder decisions locked 2026-12-06 |
| Product name (working) | Workshop POS |
| Buyer | Prospective workshop business; demo first, purchase optional |
| Deployment | Single-tenant, buyer-hosted Docker Compose |
| Locale | Bahasa Indonesia, IDR, `Asia/Jakarta` |
| License | Proprietary; copyright transfers to Buyer at handover |
| Related | [ADR-0001](../adr/0001-stack-and-architecture.md), [personal-data.md](personal-data.md), [license-inventory.md](../ops/license-inventory.md) |

## 1. Executive Summary

**Problem.** Workshop owners run service and spare-part sales across paper notes, WhatsApp, and spreadsheets. Vehicle service history is fragmented, stock and margin are invisible, multi-outlet owners cannot reconcile outlets, and supplier debts are tracked manually.

**Solution.** A self-hosted workshop POS for one business with multiple isolated outlets. The cashier creates a single **service transaction** that can contain labour only, parts only, or both, for work already finished or just starting. Transactions are final when saved and can only be corrected through an audited void. The web app is the back office; the Android app is the operational till. Customer and vehicle records are outlet-scoped; the parts catalogue is global with stock per outlet; supplier POs and payables are included. No runtime third-party processor is required.

**Success criteria.**

| ID | Measurable outcome |
|---|---|
| SC-01 | Four transaction shapes pass end-to-end: labour-only, part-only, mixed, and partial payment + settlement. |
| SC-02 | A trained cashier creates a 5-line transaction in ≤ 2 minutes on the reference Android tablet. |
| SC-03 | Cross-outlet authorization matrix produces zero data leaks; forbidden reads return `404`. |
| SC-04 | Invoice numbers are unique and gap-free per outlet/month under 20 concurrent finalizations. |
| SC-05 | After 100 mixed transactions and 10 voids, stock ledger and on-hand quantity differ by `0`. |
| SC-06 | Daily sales report reconciles to recorded payments with variance `0`. |
| SC-07 | Excel import of 1,000 rows completes in ≤ 30 seconds with a complete, downloadable error report. |
| SC-08 | Backup restore drill completes in ≤ 30 minutes; RPO ≤ 24 hours; RTO ≤ 4 hours. |
| SC-09 | Core web screens score ≥ 90 on Lighthouse Accessibility. |
| SC-10 | Demo database contains synthetic data only; no real personal data. |

## 2. User Experience & Functionality

### 2.1 Personas and access

| Persona | Scope | Primary surface | Key permissions |
|---|---|---|---|
| Owner | All outlets | Web | Everything: outlets, users, settings, void, stock override, payables, consolidated reports |
| Admin outlet | One outlet | Web | Master data, import, transactions, inventory, PO/payables, outlet reports, void |
| Cashier | One outlet | Web + Android | Create transactions, record payments, print/share receipts, view outlet history; no void |
| Mechanic | One outlet | Android | Read-only: assigned labour lines, vehicle service history; no financial totals, phone, email, or address |

A user belongs to exactly one outlet unless they are the Owner. The Owner can switch outlet context and view consolidated reports. Mechanics can be master records without a login; when they have a login, their access is read-only as above.

### 2.2 Core domain rules

1. **Vehicle belongs to a customer.** One customer can own many vehicles. A vehicle belongs to exactly one customer and one outlet at a time. Changing the owner updates the vehicle's customer link; past transactions remain attached to the vehicle.
2. **No work-order workflow.** There is no `antre → dikerjakan → selesai` lifecycle. The cashier creates a service transaction when work is finished **or** just starting. The transaction is final on save.
3. **Combined transaction.** One transaction can contain labour lines, part lines, or both. Labour-only and part-only are valid.
4. **Final on save, void to correct.** Items cannot be edited after save. A mistake is corrected by voiding the transaction with a mandatory reason; the invoice number is retained and marked `VOID`. Additional work after a final transaction is a new transaction.
5. **Payment is independent of finality.** A final transaction may be unpaid, partially paid (DP), or paid. Payments can be added later without editing items. Overpayment is rejected; cash tendered and change are recorded.
6. **Outlet isolation.** Customers, vehicles, transactions, stock, suppliers, POs, and payables are scoped to one outlet. The parts catalogue is global; stock is per outlet. The same person visiting two outlets produces two customer records and two independent histories.
7. **Mechanic per labour line.** Each labour line may reference one mechanic. Parts lines do not. Reports aggregate labour by mechanic.
8. **Money is exact.** All amounts are IDR stored as `numeric(14,2)`; no floating point. Quantities are `numeric(14,3)`.
9. **Audit everything sensitive.** Void, stock override, stock adjustment, price override, user/role change, supplier payment, and import are written to an append-only audit log.

### 2.3 User stories and acceptance criteria

#### US-01 — Customer and vehicle master
As a cashier, I want to register a customer and their vehicle so that I can serve them and keep history.

- **Given** an outlet-scoped cashier, **when** they save a customer with name and phone, **then** the customer exists only in that outlet.
- **Given** a customer, **when** the cashier adds a vehicle with a plate number, **then** the plate is normalised (uppercase, spaces removed) and unique within the outlet.
- **Given** an existing customer, **when** the cashier opens the customer, **then** all vehicles and their service history for that outlet are visible.
- **Given** a duplicate phone or plate in the same outlet, **when** the cashier saves, **then** the system offers the existing record instead of silently creating a duplicate.

#### US-02 — Create a service transaction
As a cashier, I want to combine labour and parts in one transaction so that the customer receives one invoice.

- **Given** a selected customer and vehicle, **when** the cashier adds only labour lines, **then** the transaction can be saved as a labour-only invoice.
- **Given** the same, **when** the cashier adds only part lines, **then** the transaction can be saved as a parts-only invoice.
- **Given** both line types, **when** the cashier saves, **then** one invoice contains both and totals are computed once.
- **Given** a part line, **when** the cashier saves, **then** outlet stock is decremented atomically and a stock movement is recorded.
- **Given** insufficient stock, **when** the cashier saves, **then** the save is blocked with the available quantity; only an Owner/Admin may override with a reason, which is audited.
- **Given** a successful save, **when** the transaction is persisted, **then** an invoice number unique per outlet/month is assigned and the document is immutable.
- **Given** an unpaid save, **when** the cashier reopens the invoice, **then** payments can be added but items cannot be changed.

#### US-03 — Payments
As a cashier, I want to record cash, transfer, QRIS, and card payments, including DP, so that the invoice balance is accurate.

- **Given** a transaction total, **when** the cashier records multiple payments, **then** the sum cannot exceed the total and the balance updates.
- **Given** a cash payment, **when** the cashier enters cash tendered, **then** change is calculated and shown on the receipt.
- **Given** a fully paid transaction, **when** the cashier views it, **then** status is `PAID` and no further payment is accepted.
- **Given** a voided transaction, **when** payments are viewed, **then** all payments are marked void and the refund record is visible.

#### US-04 — Void and correction
As an Owner or Admin, I want to void a wrong transaction with a reason so that stock, cash, and reports remain correct.

- **Given** a final transaction, **when** an Owner/Admin voids it, **then** a reason of at least 10 characters is required.
- **Given** a paid transaction, **when** it is voided, **then** the refund method and reference are required and recorded.
- **Given** a void, **when** it completes, **then** stock is restored exactly once, payments are marked void, the invoice number remains reserved, and the transaction displays `VOID`.
- **Given** a cashier, **when** they attempt a void, **then** the action is denied.
- **Given** an already voided transaction, **when** void is attempted again, **then** the request is rejected idempotently.

#### US-05 — Vehicle service history
As an Owner/Admin, I want to search a vehicle's history so that I can see every service performed at the outlet.

- **Given** a plate, phone, or customer name, **when** the user searches, **then** matching outlet-scoped vehicles appear.
- **Given** a vehicle, **when** history is opened, **then** transactions are listed newest-first with date, odometer, items, mechanics, total, payment status, and void status.
- **Given** a vehicle with no history, **when** history is opened, **then** an empty state with an unDraw illustration is shown.
- **Given** a transaction from another outlet, **when** history is requested, **then** it is not returned.

#### US-06 — Inventory
As an Admin, I want per-outlet stock and a global parts catalogue so that sales and purchasing are accurate.

- **Given** an Owner, **when** they create a part, **then** it is available in the global catalogue.
- **Given** an outlet, **when** stock is viewed, **then** only that outlet's on-hand and minimum quantities are shown.
- **Given** a stock adjustment, **when** an Admin saves it with a reason, **then** an immutable movement is written and on-hand changes.
- **Given** on-hand below minimum, **when** the dashboard loads, **then** the part appears in the low-stock list.
- **Given** a part sale, **when** margin is reported, **then** the cost snapshot at sale time is used, not the current catalogue cost.

#### US-07 — Supplier PO and payables
As an Admin, I want to order parts and track supplier debt so that purchasing is controlled.

- **Given** a supplier and parts, **when** an Admin creates a PO, **then** it is scoped to the outlet and numbered per outlet/month.
- **Given** an ordered PO, **when** goods arrive partially, **then** received quantities are recorded and stock increases by the received amount.
- **Given** a received PO, **when** the supplier invoice is recorded, **then** a payable with due date and total is created.
- **Given** a payable, **when** a partial payment is recorded, **then** the balance and aging update.
- **Given** payables, **when** the aging report is opened, **then** buckets are current, 1–30, 31–60, 61–90, and >90 days.
- **Given** a PO, **when** received quantity exceeds ordered quantity, **then** the receipt is rejected.

#### US-08 — Excel onboarding
As an Admin, I want to import master data from Excel so that onboarding does not require manual entry.

- **Given** the official `.xlsx` template, **when** an Admin uploads it, **then** sheets `Pelanggan`, `Kendaraan`, and `Sparepart` are validated with a preview.
- **Given** invalid rows, **when** validation runs, **then** no row is applied and an error report is downloadable.
- **Given** valid rows, **when** the import commits, **then** the sheet is applied atomically and a summary is shown.
- **Given** duplicates by phone, plate, or SKU, **when** importing, **then** existing records are skipped with warnings; nothing is overwritten silently.
- **Given** an outlet Admin, **when** importing parts, **then** the action is denied unless they are an Owner, because the catalogue is global.

#### US-09 — Reports
As an Owner, I want outlet and consolidated reports so that I can run the business.

- **Given** a date range, **when** daily sales is opened, **then** totals reconcile to payments and exclude voids by default.
- **Given** a toggle, **when** include-void is enabled, **then** voided transactions appear separately and never inflate revenue.
- **Given** multiple outlets, **when** the Owner selects consolidated, **then** totals are shown per outlet and combined.
- **Given** a mechanic and date range, **when** workload is opened, **then** labour lines and value are aggregated per mechanic.
- **Given** any report, **when** exported, **then** the file is `.xlsx` and formula-injection-safe.

#### US-10 — Receipts and printing
As a cashier, I want a thermal receipt and a PDF so that the customer gets proof of service.

- **Given** a saved transaction, **when** the cashier prints from web, **then** a 58 mm or 80 mm CSS layout is produced via the browser print dialog.
- **Given** the Android app, **when** the cashier selects a paired ESC/POS printer, **then** the receipt prints over Bluetooth.
- **Given** no printer or a failed connection, **when** printing fails, **then** the app offers PDF/share and does not crash.
- **Given** an invoice, **when** PDF is requested, **then** an A4 PDF is generated server-side with outlet header, items, payments, balance, and footer.
- **Given** a receipt, **when** it is rendered, **then** it contains no data beyond what the customer needs.

#### US-11 — Demo dataset
As a prospective buyer, I want a realistic demo so that I can evaluate the product before purchase.

- **Given** `SEED_DEMO_DATA=true`, **when** seeding runs, **then** two outlets, synthetic customers/vehicles, parts, suppliers, transactions, and payables are created.
- **Given** demo mode, **when** the web app loads, **then** a persistent `DEMO` banner is visible.
- **Given** a production deployment, **when** seeding runs without the flag, **then** it refuses to insert demo data.
- **Given** all seed data, **when** reviewed, **then** every email uses `example.com` and every phone is in a reserved fictional range.

### 2.4 EARS functional requirements

| ID | Requirement |
|---|---|
| FR-001 | When a cashier saves a service transaction, the system shall assign an invoice number unique per outlet and month and persist the transaction as final. |
| FR-002 | When a transaction contains part lines, the system shall decrement outlet stock atomically and append stock movements. |
| FR-003 | If outlet stock is insufficient, the system shall block finalisation unless an Owner/Admin overrides with a reason, and shall audit the override. |
| FR-004 | Where a labour line is saved, the system shall allow one optional mechanic reference per line. |
| FR-005 | When a transaction is voided, the system shall require a reason, preserve the invoice number, reverse stock, void payments, record any refund, and audit the actor and timestamp. |
| FR-006 | When a payment is recorded, the system shall reject overpayment beyond the balance and record cash tendered and change. |
| FR-007 | When a customer or vehicle is created, the system shall scope it to exactly one outlet. |
| FR-008 | Where a user is not an Owner, the system shall limit all reads and writes to the user's assigned outlet. |
| FR-009 | When a PO is received, the system shall increase stock by the received quantity and create or update the supplier payable. |
| FR-010 | When a supplier payment is recorded, the system shall update the payable balance and aging without allowing overpayment. |
| FR-011 | When an Excel import is submitted, the system shall validate every row, show a preview, and apply each sheet atomically or reject it with an error report. |
| FR-012 | When a report is requested, the system shall exclude voided transactions by default and allow an explicit include-void filter. |
| FR-013 | When a transaction is saved unpaid or partially paid, the system shall show the balance and accept later payments without editing items. |
| FR-014 | When a user signs in, the system shall create a session scoped to the user's roles and outlets. |
| FR-015 | When the Android app prints, the system shall send an ESC/POS receipt to the selected Bluetooth printer. |
| FR-016 | When an import file exceeds 10 MB or 5,000 rows per sheet, the system shall reject it before parsing. |
| FR-017 | When any list is requested, the system shall paginate by default and return a stable cursor. |
| FR-018 | When a sensitive action occurs, the system shall append an audit event containing actor, outlet, action, entity, and timestamp, with no secrets or unnecessary PII. |

### 2.5 Non-goals (explicit)

- Work-order status workflow, queue board, or job assignment lifecycle.
- Draft editing after save; corrections are void + re-create.
- Booking/appointment, customer portal, loyalty, promo engine, mechanic commission.
- Payment gateway, dynamic QRIS, e-Faktur, tax filing, general ledger, payroll.
- WhatsApp/email automation, push notifications, SMS, automated service reminders.
- Vehicle photos, barcode scanning, offline transaction queue, iOS Bluetooth.
- Multi-tenant SaaS, public self-signup, cross-outlet customer history.
- Third-party analytics, error tracking, feature flags, LLM/AI features.
- Kubernetes, Redis, message queue, object storage.

### 2.6 Error handling

| Condition | Behaviour |
|---|---|
| Invalid credentials | Generic `401`; rate-limited; audited without password |
| Insufficient stock | `409` with part, requested, available; override path for Owner/Admin |
| Duplicate invoice number | Transaction rolls back; unique constraint prevents duplicates; safe retry |
| Overpayment | `422`; no payment row written |
| Void without reason | `422`; no state change |
| Cross-outlet read/write | `404` to avoid resource enumeration; audited |
| Import validation failure | `422` + downloadable error report; zero rows applied |
| Import file too large | `413` before parsing |
| Bluetooth unavailable | Fallback to PDF/share; user-visible message |
| Network loss during save | Client keeps the form state, shows retry; no duplicate invoice (idempotency key) |
| Printer out of paper | User-visible error; transaction remains saved |
| Backup missing | Health check warns; deploy blocked until backup policy is confirmed |

## 3. AI System Requirements

Not applicable. The MVP has no AI/LLM features, no model calls, and no personal data sent to external models. unDraw assets are embedded as static SVG and must not be used for AI/ML training, per their license.

## 4. Technical Specifications

### 4.1 Architecture overview

```mermaid
graph LR
  subgraph Buyer["Buyer-hosted Docker Compose"]
    Caddy["Caddy TLS / reverse proxy"] --> Web["Next.js 16 web + REST API"]
    Web --> DB[("PostgreSQL 17")]
    Web --> Backup[("Local backup volume")]
  end
  Browser["Owner / Admin / Cashier browser"] -->|HTTPS| Caddy
  Android["Android app (Expo + gluestack-ui)"] -->|HTTPS REST| Caddy
  Android -->|Bluetooth ESC/POS| Printer["Thermal printer 58/80 mm"]
```

Detailed decisions and trade-offs: [ADR-0001](../adr/0001-stack-and-architecture.md).

### 4.2 Data model (summary)

| Area | Tables |
|---|---|
| Identity | `users`, `sessions`, `accounts`, `verifications`, `outlets`, `outlet_memberships` |
| Workshop | `mechanics`, `customers`, `vehicles` |
| Catalogue & stock | `parts`, `inventory_stock`, `stock_movements` |
| Sales | `service_transactions`, `service_transaction_items`, `payments`, `document_sequences` |
| Purchasing | `suppliers`, `purchase_orders`, `purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`, `supplier_invoices`, `supplier_payments` |
| Platform | `audit_events`, `import_jobs`, `idempotency_keys` |

Key invariants:

- `customers`, `vehicles`, `transactions`, `stock`, `suppliers`, `POs`, and payables carry `outlet_id`; unique keys include it.
- `parts.sku` is globally unique. `inventory_stock` is unique on `(outlet_id, part_id)`.
- `service_transactions.invoice_number` is unique on `(outlet_id, invoice_number)`.
- Financial rows are never hard-deleted. Void is a state change with audit.
- `sum(non-void payments) ≤ transaction.total`; enforced in a DB transaction and tested.
- Stock on hand equals the sum of movements; a reconciliation test enforces it.

### 4.3 API surface

Base path `/api/v1`. Auth via Better Auth at `/api/auth/*`.

| Resource | Endpoints |
|---|---|
| Session | `GET /me`, `POST /auth/sign-in/email`, `POST /auth/sign-out` |
| Outlets | `GET /outlets`, `GET /outlets/:id` |
| Customers / vehicles | CRUD, search, vehicle history |
| Parts / stock | CRUD, stock movements, adjustments, low-stock |
| Transactions | create, list, detail, void, receipt PDF, payments |
| Purchasing | suppliers, POs, receive, supplier invoices, payments, aging |
| Reports | daily sales, revenue by method/type, mechanic workload, stock, payables aging, void log |
| Imports | template download, validate/preview, commit, error report |
| Health | `GET /health` (liveness + DB check) |

Conventions: cursor pagination, `{ data, nextCursor }`, `{ error: { code, message, details? } }`, Zod validation at every boundary, `Idempotency-Key` on transaction and payment creation.

### 4.4 Security and privacy

- TLS via Caddy; HSTS and security headers.
- Passwords hashed by Better Auth; no plaintext or reversible storage.
- Web session cookie `HttpOnly`, `Secure`, `SameSite=Lax`; mobile bearer token in OS secure storage.
- Deny-by-default RBAC; every repository call requires an outlet scope derived from the session.
- No PII in application logs; structured logs redact cookies, authorization headers, passwords, tokens, phone, and email.
- Audit log for void, override, adjustments, user/role changes, payments, and imports.
- No third-party runtime processors; no analytics, error tracking, or external LLM calls.
- Backups contain personal data; directory permissions `0700`, optional `age` encryption, buyer-controlled offsite.
- Detailed inventory and UU PDP checklist: [personal-data.md](personal-data.md).

### 4.5 Non-functional requirements

| Area | Target |
|---|---|
| Performance | Transaction save p95 ≤ 500 ms server-side for 20 lines; list queries ≤ 300 ms at 50 rows |
| Scale | 1 business, 1–10 outlets, ≤ 100 users, ≤ 100k transactions/year |
| Availability | Single instance; documented maintenance window; health checks |
| Backup | Daily automatic, 7 daily + 4 weekly retention, restore drill ≤ 30 min |
| Accessibility | WCAG 2.1 AA; keyboard navigable; focus visible; Lighthouse ≥ 90 |
| Browser | Latest 2 versions of Chrome, Edge, Safari |
| Mobile | Android 10+; 2 GB RAM reference device; Expo development build |
| Locale | Bahasa Indonesia; IDR; `Asia/Jakarta`; dates `dd MMM yyyy` |
| Observability | JSON logs, audit events, `/health`; no external telemetry |

## 5. Risks & Roadmap

### 5.1 Phased roadmap

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 — Foundation | Monorepo, tooling, Docker Compose, DB schema/migrations, auth shell, health, seed skeleton | Clean install, typecheck/lint/tests, Compose up, login, outlet scope test |
| 1 — Master data | Outlets, users, customers, vehicles, mechanics, parts, stock, Excel import | Import 1,000 rows; outlet isolation matrix passes |
| 2 — Sales | Service transactions, labour/parts lines, payments, receipts, void, history | Four transaction shapes pass; stock/void reconciliation passes |
| 3 — Purchasing | Suppliers, PO, receiving, supplier invoices, payments, aging | Partial receive and partial payment reconcile |
| 4 — Reports & mobile | Reports, Android app, Bluetooth printing, demo seed | Demo script passes on reference device |
| 5 — Handover | Hardening, backup/restore drill, privacy review, license audit, docs | Zero neutrality violations; restore drill ≤ 30 min |

### 5.2 Technical and product risks

| Risk | Impact | Mitigation |
|---|---|---|
| Scope: multi-outlet + payables + native printing in MVP | Schedule slip | Thin vertical slices; PO/payables after sales; Android-only printing |
| Bluetooth printer compatibility | Demo failure | Test matrix of common ESC/POS printers; PDF fallback; no iOS in MVP |
| Invoice numbering under concurrency | Duplicate/gap | Counter row lock + unique constraint + concurrency test |
| Stock drift | Wrong margin/stock | Immutable ledger, atomic updates, reconciliation test |
| Outlet isolation leak | Privacy/trust | Repository-level scope, authorization matrix, `404` for forbidden reads |
| Excel import quality | Bad master data | Official template, preview, atomic apply, dedupe, error report |
| Self-hosted operations | Downtime/data loss | Compose, health checks, backup/restore scripts, runbook, restore drill |
| Native build complexity | Mobile blocked | Expo prebuild + local Gradle; avoid EAS dependency; document plugins |
| Buyer legal obligations | Compliance | Buyer as Controller, no processors, retention policy, legal review |
| Global service-catalogue write | An Admin in any outlet can edit the global service list, widening the parts policy (parts remain Owner-only) | Founder-approved Owner/Admin CRUD for services only; every create/price/activate/deactivate is audited with no PII; cashier/mechanic denial and no transaction FK are covered by integration/Playwright tests; recorded in this §5.2 row, `docs/STATUS.md` §7, and the service integration test description |

### 5.3 Open decisions (owner: Buyer/Founder)

1. Confirm retention policy with Buyer legal counsel: transaction/tax records 10 years; customer contact anonymised after 5 years of inactivity.
2. Complete the copyright holder line in `LICENSE` at handover with the Buyer's legal entity.
3. Buyer branding: final product name, logo, accent colour, receipt header/footer.
4. Domain, TLS, hosting provider, and offsite backup destination.
5. Whether iOS Bluetooth printing is funded after MVP.
6. Whether Buyer requires a formal DPIA; current screening finds no high-risk processing.
7. Final approval of the permission matrix and cashier discount limits.
