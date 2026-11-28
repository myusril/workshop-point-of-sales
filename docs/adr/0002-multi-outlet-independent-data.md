# ADR 0002 — Multi-Outlet Independent Data (No Central Catalog)

| | |
|---|---|
| **Status** | Accepted — product direction and D-13–D-17 resolved by the founder on 2026-11-29; **implementation not started**. Existing data is disposable, so no backfill is required; the M1 split remains a contingency |
| **Date** | 2026-11-29 |
| **Supersedes** | Nothing. Amends the product rules in ADR-0001 §1.1 that assumed a business-wide plate and business-wide vehicle history |
| **Related** | `docs/product/PRD.md` §2.5, §4.1, US-21 (FR-072–FR-075, BR-006, BR-012, BR-013), `docs/product/personal-data.md` §2.1, `docs/adr/0001-stack-and-architecture.md` |

---

## Founder Summary

One workshop business may operate several outlets, but **each outlet is its own workspace**. There is no central catalog, no shared customer or vehicle master, no business-wide vehicle history, and no consolidated report. Every operational record — product, service, stock, order, customer, vehicle, report — is owned by exactly one outlet, and every screen resolves exactly one active outlet. The Owner and Admin can switch branches; they cannot see two branches mixed in one list or total.

The single deliberate cross-outlet operation is a **manual stock transfer**: an authorized user moves a quantity from one outlet's ledger to another's, with a reason, paired atomic ledger rows, no revenue, and no automatic product creation. The mobile app keeps its current start behavior (first active outlet, no picker, no remembered outlet) and clears outlet-scoped caches on switch.

This ADR records the target model and the work required. **No schema, migration, API, UI, transfer workflow, cache, or test is implemented by this document.** Existing data is development/test data only; the founder confirmed on 2026-11-29 that it may be reset and reseeded, so no backfill is required. The M1 split rule in §7 remains documented as a contingency if a non-empty dataset appears before or after implementation.

---

## 1. Context & Constraints

### 1.1 Current state (verified against the repository, not assumed)

- WP1–WP9 are merged. The delivered product already enforces outlet-scoped catalog, stock ledger, orders, reports, and audit (AGENTS.md; `docs/STATUS.md`).
- Products and services already belong to one outlet, with SKU unique per outlet (PRD FR-010, FR-015; BR-012's prior wording).
- Customers and vehicles are **business-level master data**: the schema has no outlet column, and the normalized plate is unique across the whole business (PRD 1.1-draft BR-006; `docs/STATUS.md` §7.7 notes this explicitly).
- Owner and Admin currently see business-wide vehicle history; Cashier and Mechanic see their outlet (PRD 1.1-draft FR-024, AC10.4).
- Reports are already per outlet, but the PRD's report filter wording (FR-067) allowed an outlet filter rather than requiring exactly one outlet.
- Mobile sign-in picks the first active outlet in scope and has no last-used memory (`docs/STATUS.md` §7.21).

### 1.2 Founder decisions (2026-11-29)

| # | Decision |
|---|---|
| FD-1 | **All operational data is outlet-scoped, including customers and vehicles.** Vehicle history is visible only from the outlet where the service happened. |
| FD-2 | **Reporting is per outlet only.** No consolidated all-outlet report or dashboard. |
| FD-3 | **Manual stock transfer between outlets is required**, with explicit authorization and audit. |
| FD-4 | **Mobile keeps the first-active-outlet behavior.** No mandatory outlet picker and no remembered outlet. |

### 1.3 Constraints

- One installation still serves exactly one workshop business; multi-tenant SaaS remains out of scope (PRD §2.3, NFR-012).
- Existing architecture stands: PostgreSQL + Drizzle, Next.js route handlers, Expo/SQLite outbox, server-authoritative stock, append-only ledgers, integer IDR (ADR-0001).
- No new dependency, service, realtime channel, or paid infrastructure is needed for this model.
- Personal data is governed by UU PDP; outlet ownership changes where records live and who may read them (`docs/product/personal-data.md`).
- Existing data must be migrated safely; a wrong split silently changes which branch can see a customer or vehicle.

---

## 2. Decision

1. **Outlet-owned records.** Products, services, stock ledger rows, orders, order lines, payments, refunds, customers, vehicles, reports, and audit targets are owned by exactly one outlet. Ownership is a data-model property, not a UI filter.
2. **No central catalog.** Each outlet maintains its own items. Nothing is copied, synced, or price-propagated. The same physical part at two outlets is two products with independent cost, price, stock, and low-stock threshold.
3. **No shared customer or vehicle master.** A customer or vehicle created at one outlet is invisible at another. The same person or plate may exist independently at each outlet as a separate record with its own history.
4. **Plate uniqueness is per outlet.** The unique key is `(outlet, normalized_plate)`, not the normalized plate alone. BR-006 and D-5 are amended accordingly.
5. **History is outlet-scoped for every role.** Owner and Admin see another outlet's history only after switching the active outlet. No view or total combines outlets. BR-012 and FR-024 are amended accordingly.
6. **Reports are per outlet.** Every report and CSV export resolves exactly one outlet and names it. No consolidated report, dashboard, or export exists.
7. **Manual transfer is the only cross-outlet operation.** It moves stock quantity between two outlet ledgers with Owner/Admin authorization, a reason, paired atomic ledger rows, idempotency, and audit. It creates no order, payment, tax, or revenue, and never auto-creates a destination product unless D-14 is later changed.
8. **Mobile keeps FD-4.** The app starts on the first active outlet in scope. Switching reloads outlet-scoped caches, removes the previous outlet's rows, and is blocked while the current outlet has pending sales.
9. **One active outlet per request.** The session resolves the active outlet; the data layer requires it. Omitting the outlet predicate is a defect, not a default to "all outlets".

---

## 3. Consequences

### 3.1 Positive

- A staff member cannot accidentally read or change another branch's customers, vehicles, orders, stock, or reports; the isolation is enforced server-side.
- Each outlet's numbers are unambiguous: no hidden cross-outlet totals, no duplicate-looking customers, no plate collision between branches.
- The model matches how a small workshop group actually operates: separate counters and shelves, one owner.
- No new infrastructure: no central catalog service, no sync, no realtime bus.
- Personal-data exposure is reduced: one outlet's staff cannot enumerate another outlet's customers or plates.

### 3.2 Negative / accepted trade-offs

- **Duplicate master data.** The same customer or plate at two outlets is entered twice and can drift (different phone number, different odometer). This is accepted to keep outlets independent.
- **No cross-outlet customer lookup.** A customer who visits two branches is not recognized automatically; staff must create the record at the second branch.
- **Owner loses a single business-wide vehicle history.** The Owner must switch outlet to see the other branch's visits; there is no combined timeline.
- **Transfer needs a destination product.** The destination outlet must already carry the item. If it does not, the transfer is blocked; creating the item is a separate manual action (unless D-14 changes this).
- **Migration cost and risk.** Existing business-wide rows must be split; a wrong assignment changes visibility and can duplicate personal data unnecessarily.
- **More queries carry an outlet predicate.** Every read path must be reviewed; a missing predicate is a cross-outlet leak.

---

## 4. Data-Model Implications (target; not implemented)

### 4.1 Ownership and keys

| Entity | Target ownership | Key / uniqueness | Notes |
|---|---|---|---|
| Product, service | `outlet_id` (already) | SKU unique per outlet (already) | No change beyond confirming the predicate is mandatory |
| Stock ledger | `outlet_id` via product and row | append-only | Add `TRANSFER_OUT` / `TRANSFER_IN` references (BR-013) when transfer ships |
| Order, order line, payment, refund | `outlet_id` via order (already) | business-wide client key (existing); a transfer uses its own key scoped to business + creating outlet + actor | Customer/vehicle references must point to records of the same outlet |
| Customer | add `outlet_id` | no cross-outlet identity/uniqueness rule; any duplicate warning is outlet-scoped and must not disclose a match elsewhere | Same person at two outlets = two rows; creating the second row succeeds |
| Vehicle | add `outlet_id` | **unique `(outlet_id, normalized_plate)`**; drop business-wide plate uniqueness | Same plate at two outlets = two rows with separate history |
| Report / export | derived | outlet predicate required | No aggregate query without an outlet |
| Audit | business-wide log, outlet-tagged target | append-only | Owner-only read; payloads carry IDs, not PII |

### 4.2 Referential rules

- An order's `outlet_id` must equal its customer's and vehicle's `outlet_id`. A cross-outlet reference is invalid and must be rejected at the service layer and, where feasible, by a database constraint or trigger.
- Vehicle history is `orders where outlet_id = active_outlet and vehicle_id = …`. A plate lookup at Outlet B never falls back to Outlet A's vehicle.
- A customer list/picker at Outlet B queries only `customers where outlet_id = B`; no "did you mean the other branch?" suggestion.
- A report query must include `outlet_id = active_outlet`; a query without it is a defect.
- Deleting or anonymizing a customer/vehicle affects only the owning outlet row (PRD §7.4, personal-data §5).

### 4.3 Migration of existing rows

Existing customers/vehicles have no outlet. The split must run before `(outlet_id, normalized_plate)` can be enforced. See §7.

### 4.4 Outlet switch and caching

- Web: the active outlet is server-resolved session context; a switch re-issues outlet-scoped reads. The previous outlet's rows must not remain visible under the new label.
- Mobile: cache tables are keyed by outlet; on switch, the new outlet's snapshot replaces the old one, and the old rows are removed from the visible list. The outbox stays scoped to its outlet and blocks switching while pending.

---

## 5. Manual Stock Transfer Design (target; not implemented)

### 5.1 Document and flow

1. Owner or Admin selects **source outlet**, **destination outlet**, **source product**, **existing destination product**, **positive integer quantity**, and a mandatory **reason/reference**.
2. The server resolves both outlets from the session's business, checks the role, and locks the source product row (`FOR UPDATE`) inside one transaction.
3. It verifies source stock ≥ quantity and that the destination product is active and belongs to the destination outlet. Failure writes nothing.
4. It inserts one `TRANSFER_OUT` ledger row at the source (negative quantity, before/after) and one `TRANSFER_IN` row at the destination (positive quantity, before/after), sharing a transfer reference.
5. It writes one audit entry with actor, both outlets, both product IDs, quantity, reason, and timestamp. It commits.
6. Replaying the same client idempotency key by the same actor and creating outlet returns the original transfer and writes no second ledger pair. A replay by a different actor or outlet is rejected without returning the original transfer or any of its data; the key space is business + creating outlet + actor, not business-wide (the existing business-wide client key must not be reused for transfers).

### 5.2 Invariants

- **Atomic:** both ledger rows commit or neither does.
- **Non-negative source:** no override path; insufficient source blocks the transfer.
- **No revenue:** no order, line, payment, refund, tax, discount, or revenue row; sales and end-of-day reports are unchanged.
- **No auto-create:** a missing/inactive destination product blocks the transfer (D-14 resolved: block, no auto-create).
- **Outcome accounting:** stock-on-hand, stock movement history, and stock valuation change at both outlets. If destination cost differs, MVP recognizes no gain/loss; the valuation uses the destination product's recorded cost. This is recorded as a limitation, not a hidden accounting entry.
- **Append-only:** the transfer writes ledger rows; it never edits or deletes them.
- **Auditable:** actor, target outlets, product mapping, quantity, and reason are recorded; no customer PII is included.

### 5.3 Authorization

- Owner and Admin may create and post a transfer in one step (D-15 resolved: one step).
- Cashier and Mechanic are denied; the denial is audited.
- A transfer between two outlets the actor cannot access is denied; Owner/Admin have access to all outlets of the business.
- A second approver or draft→approve workflow (D-15 option b) was rejected for MVP; adding it later would need a new founder decision and a state machine.

### 5.4 Reporting and UI

- The transfer document is the only screen allowed to show two outlets at once. It must label both explicitly (source and destination), never present a combined stock total, and show the two ledger consequences after commit.
- The stock movement history at each outlet shows its own leg with the shared transfer reference and a link to the transfer document.
- The transfer is not a sale; it does not appear in sales, payment-mix, tax, or end-of-day revenue figures. It does appear in stock valuation and stock movement.
- Offline/mobile transfer is out of scope for the first implementation unless a later brief adds it; a transfer requires the server.

---

## 6. Alternatives Considered

| ID | Alternative | Why rejected |
|---|---|---|
| A1 | **Central catalog with per-outlet stock** | Contradicts FD-1/FD-2 and the founder's "tanpa katalog terpusat" request. It creates shared price/cost ownership, propagation rules, and a second source of truth for items. Outlets would no longer be independent workspaces. |
| A2 | **Shared customer/vehicle master with outlet-scoped orders** | The current model. It lets any outlet see and edit another outlet's customer/vehicle, which is exactly the confusion the founder wants to prevent. It also makes cross-outlet history the default. Rejected by FD-1. |
| A3 | **Consolidated all-outlet dashboard, with per-outlet detail** | Rejected by FD-2. A consolidated total invites staff to act on numbers they cannot reconcile to one outlet and complicates authorization. The Owner can still compare by switching outlets and reading each report. |
| A4 | **Automatic stock transfer (reorder/transfer suggestions or auto-post)** | Moves stock without an explicit human decision and reason. It can hide shrinkage or mis-assignment and needs a forecasting/replenishment model that is out of MVP. Manual transfer is the only approved bridge. |
| A5 | **Multi-tenant per business (each business isolated in one installation)** | Solves a different problem: several independent companies on one deployment. This ADR is about several outlets of one company. Multi-tenant SaaS remains out of scope (PRD §2.3, NFR-012). |
| A6 | **Business-wide vehicle history read-only for Owner/Admin** | Would preserve convenience but contradicts FD-1 and BR-012's amended rule. A read-only cross-outlet view still exposes another outlet's customer-linked data and creates a second history definition. Rejected; the Owner switches outlet instead. |
| A7 | **Copy the catalog to a new outlet at creation** | Creates drift and an implicit central template; a price change at the source would not propagate, and the copy would look authoritative. Rejected; each outlet creates its own items. |

---

## 7. Migration Strategy for Existing Business-Wide Customers and Vehicles

**Status: D-13 resolved 2026-11-29. There is no real or staging data; the development database may be reset and reseeded, so no backfill runs for this delivery.** The schema change is applied to the reset database. The options and M1 rule below remain as the contingency for any non-empty dataset that appears at implementation time or later; in that case the founder designates a legacy outlet before the run. No schema change is performed by this ADR.

### 7.1 Options

| Option | Rule | Consequence |
|---|---|---|
| **M1 — Most-recent-order outlet, duplicate per using outlet (recommended)** | For each customer/vehicle, collect the distinct outlets of its orders. One outlet → assign there. Several → duplicate the master row once per outlet and re-point each order to the copy for that order's outlet. No orders → flag as unresolvable; do not guess silently. | Preserves every order's outlet and history; duplicates only records genuinely used at several outlets; minimizes copied PII. Requires a mapping table and a review queue for no-order rows. |
| M2 — Duplicate to every active outlet | Copy every customer/vehicle to all active outlets. | Simple, but copies personal data to outlets that never served the person and creates false history; privacy minimization fails. |
| M3 — Assign to one primary outlet, archive the rest | Pick one outlet (e.g., oldest or most orders) and hide the record elsewhere. | Cheap, but orders at other outlets lose a valid customer/vehicle reference or become orphaned; history breaks. |
| M4 — Keep business-wide master and only scope new rows | New rows get an outlet; legacy rows stay shared. | Permanent mixed model, two visibility rules, and a leak path. Rejected. |

### 7.2 Contingency rule (M1) in detail

Use this only if a non-empty customer/vehicle dataset must be preserved. A reset/reseed is the default and approved path.

1. **Derive outlet set** per customer/vehicle from `orders.outlet_id` (and order-line vehicle references). Orders already carry the outlet.
2. **Single-outlet record:** set `outlet_id` to that outlet. No duplication.
3. **Multi-outlet record:** create one copy per distinct outlet, preserving field values; map each order to the copy whose `outlet_id` equals the order's outlet. Keep a migration mapping (`legacy_id → new_id, outlet_id`) for verification and rollback. The mapping is the only artifact that links one person's records across outlets: restrict it to migration/DB-operations access, expose it in no product read, report, export, audit view, or support query, and dispose of it after reconciliation (or give it an explicit retention rule approved by a new founder decision).
4. **No-order record:** place in a review list. Recommended default for the migration run: assign to the outlet of the customer's most recent order (if any), otherwise to a founder-designated **legacy outlet** at migration time, marked `MIGRATION_REVIEW`. Do not silently distribute these rows. The founder approves the default and the review process before the run.
5. **Same plate at multiple outlets after split:** the per-outlet unique constraint now permits the duplicates; verify each outlet has at most one row per normalized plate before creating the constraint. If a single outlet has duplicate plates (should not exist under the old business-wide unique key), stop and report; do not merge silently.
6. **Audit and backup:** take a verified backup, run the split in one transaction (or a resumable batch with a recorded checkpoint), write a migration audit entry with counts per outcome (assigned, duplicated, flagged), and preserve before/after counts by outlet.
7. **Verification:** pre/post reconciliation — every order keeps its `outlet_id`; every order's customer/vehicle belongs to the same outlet; no order loses its reference; total orders, payments, and ledger rows unchanged; stock unchanged; the count of customer/vehicle rows equals assigned + duplicates + flagged. A dry-run report with counts and samples is produced before the real run.
8. **Rollback:** restore the pre-migration backup if reconciliation fails. The migration is not considered reversible row-by-row; the backup is the rollback.

### 7.3 Personal-data consequence

M1 duplicates only records used at more than one outlet. That duplication is necessary to keep each order's history visible at its own outlet, but it means the same person's contact data exists in more than one outlet. The migration must report how many subjects are duplicated, and the buyer's privacy notice/DSR process must treat each outlet record separately (`docs/product/personal-data.md` §2.1). Rows in the review list must not be exposed to staff at an arbitrary outlet before the Owner resolves them.

---

## 8. Security and Privacy

- **Deny-by-default, server-side.** Every non-health endpoint resolves role and active outlet from the session. The UI hiding a control is cosmetic.
- **No existence oracle.** A cross-outlet request returns a denial that does not reveal whether the record exists in the other outlet; the message is the same for "not found in your outlet" and "belongs to another outlet". The denial audit records actor, action, and target outlet — never the other outlet's customer name, phone, plate, or order content.
- **Audit minimization.** Transfer and denial audit payloads carry IDs, outlet IDs, counts, and the user-entered reason. They do not copy customer PII. Export/anonymization audits record field names and counts, not erased values.
- **No PII in logs or errors.** Application logs, error trackers, and API error bodies never contain customer names, phones, plates, or other outlet record data.
- **Cache isolation.** Mobile caches and exported receipt files are outlet-scoped. On switch, sign-out, or loss of an outlet assignment, the previous outlet's cached customer, vehicle, order, catalog, and stock rows are **purged or replaced on disk**, not merely hidden; sign-out clears personal caches. A 401 must not delete paid-but-unsynced sales (existing rule).
- **Reason-field minimization.** Void, adjustment, and transfer reasons carry a UI minimization warning and a length cap. Audit entries store the validated reason only; staff must not paste customer names, phones, plates, or other personal data into a reason, and the audit log must not become a personal-data store.
- **Rate limiting and detection.** Repeated cross-outlet denials from one session or actor are rate-limited, and the pattern is filterable by the Owner in the audit log. Authentication failure limiting remains separate; neither replaces server-side authorization.
- **Deactivated outlet (D-16 resolved).** A deactivated outlet is read-only and reachable only by the Owner for reporting, DSR, and transfer-out; it is hidden from Cashier/Mechanic and from mobile starts, and accepts no new order, stock-in, or transfer-in. Its historical personal data is not exposed to staff who no longer have a reason to read it.
- **DSR search across outlets (D-17 resolved).** The product does not merge customer records and has no cross-outlet locator in MVP, so a subject search is performed outlet by outlet and the DSR evidence records the outlets checked. A counts-only, Owner-only, audited locator would need a new founder decision; it must never return fields or a merged profile.
- **Transfer is not a data-sharing channel.** It carries product mapping and quantity only; it cannot be used to move a customer, vehicle, or order between outlets.
- **UU PDP.** Outlet ownership limits who may read personal data and makes anonymization/export per record. It also means one person may have several records; the buyer's DSR process must search each outlet deliberately. Counsel must confirm the cross-outlet search obligation and the privacy-notice wording.
- **No new processor or data location.** This model adds no third-party service, so it does not create a new processor relationship or cross-border transfer.

---

## 9. Implementation Phases (all future work; none started)

| Phase | Scope | Exit evidence |
|---|---|---|
| P0 — Documentation (this task) | PRD/ADR/personal-data/STATUS updated; contradictions removed; decisions recorded | This ADR, PRD 1.2-draft, review records |
| P1 — Schema and constraints | Add `outlet_id` to customers/vehicles; composite unique plate; cross-outlet reference guards; transfer table and ledger types (if transfer ships in the same slice) | Migration reviewed; constraint tests; no production run yet |
| P2 — Data preparation | Reset and reseed the development database (no real data). If a non-empty dataset exists, run the approved M1 split with dry-run, backup, reconciliation, and review queue | Fresh seed evidence; or migration report with counts and rollback rehearsed |
| P3 — Read/write services | Outlet predicate mandatory on every customer/vehicle/order/report read; cross-outlet denial + audit; no existence oracle | Integration tests for denial and ownership |
| P4 — Web UI | Active-outlet label, switch reset, per-outlet lists/history/reports, explicit loading/empty/error/disabled/long-content states, accessible switch | Playwright + axe evidence at 320–1440 px |
| P5 — Mobile | First-active-outlet start preserved; switch reloads outlet caches; pending-queue block; offline refusal; no stale rows | Mobile tests + real-device evidence (no emulator) |
| P6 — Manual transfer | Transfer document, authorization, atomic paired ledger, idempotency, audit, stock/valuation effect, no revenue | Integration + E2E transfer evidence; denial evidence |
| P7 — Reports/exports | One-outlet report/export, filename/header naming the outlet, no consolidated surface | Recomputation and CSV evidence per outlet |

Each phase is a separate brief. P1/P2 are **sensitive** and require `security-reviewer`. No production run exists; a contingency backfill would need a new founder decision and a verified backup before it runs.

---

## 10. Acceptance-Test Obligations (future; no tests exist now)

| Area | Required test |
|---|---|
| Customer/vehicle ownership | Create at A; list/search/detail at B returns nothing; direct ID at B denied and audited |
| Same plate | Same normalized plate at A and B creates two rows; each history contains only its outlet's orders; per-outlet uniqueness still rejects a duplicate at one outlet |
| History | Owner/Admin at A sees only A; after switch to B sees only B; no combined total; 1,000-order page remains within NFR-002 |
| Reports/exports | Every report and CSV names one outlet and excludes the other; Cashier cross-outlet report denied and audited; no consolidated endpoint/view |
| Cross-outlet denial | Matrix over customer, vehicle, order, stock ledger, catalog, report, export, direct ID, **and Owner/Admin direct ID without switching**; no state change; audit row; identical status/body/message for "not in this outlet" and "exists in another outlet"; no other-outlet name, count, or record hint |
| Enumeration | Paged/search/count endpoints return no other-outlet row or count; repeated denials are rate-limited and visible to the Owner; a cross-actor/outlet transfer replay returns no original data |
| Transfer happy path | Stock 10 → 7 at source, destination +3; exactly two ledger rows with one reference; no order/payment/tax/revenue; audit row |
| Transfer atomicity | Injected failure after the first ledger insert leaves both ledgers unchanged; concurrent sale at source cannot make source negative |
| Transfer boundaries | Cashier/Mechanic denied; insufficient source blocked; missing/inactive destination blocked; no auto-create; replay with same key returns original and writes no second pair |
| Transfer reporting | Sales, payment mix, tax, and end-of-day unchanged; stock valuation and movement history reflect both legs |
| Mobile | First-active-outlet start; switch **purges or replaces the cache on disk** and a direct cache inspection finds no previous-outlet personal row; lost assignment purges at next online session; pending-queue block; offline switch refused; 401 preserves paid-unsynced sales |
| Privacy | Reason fields enforce the minimization warning/length cap; audit entries for transfer/denial/anonymization carry no customer PII; deactivated outlet is Owner-read-only per D-16; DSR evidence records the outlets searched; migration mapping is not reachable from any product read |
| Web E2E | Switch outlet resets lists; active outlet label visible; loading/empty/error states distinct; 320–1440 px no clipped outlet label or action |
| Accessibility | Active outlet exposed as text/accessible name; switch announced via live region; selected state programmatic; keyboard reachable; touch targets ≥ 44 dp |
| Migration (P2) | Dry-run counts; every order keeps its outlet and gains a same-outlet customer/vehicle; row counts reconcile; flagged rows stay out of staff lists; restore rollback rehearsed |
| Regression | Existing money, stock, idempotency, void, offline-sync, and report tests stay green; no business-wide plate/history assertion remains |

---

## 11. Consequences for Existing Documents

- `docs/product/PRD.md` 1.2-draft amends BR-006, BR-012, FR-004, FR-021, FR-024, FR-067, NFR-012; adds FR-072–FR-075, BR-013, §2.5, §4.1, US-21, NFR-014, SM-11, and D-13–D-17.
- `docs/product/personal-data.md` adds outlet ownership, per-record anonymization/export, and the transfer exception.
- `docs/plan/work-packages.md` still contains "unique normalized plate per business" in its WP2/WP5 descriptions. That file is **not owned by this task** and must be revised by its owner before implementation; until then it contradicts the PRD and this ADR.
- `AGENTS.md` still states "Uniqueness is per business, enforced at the database level" (plate normalization) and "full service history per plate". It is the engineering guide implementers actually follow, so its owner must revise those lines before P1/P2; this task does not edit it.
- `docs/ops/decision-policy.md` §7 has no entry yet for the 2026-11-29 decisions (last is `DEC-0024`). Its owner must append the Tier 3 outlet-scoping decision (proposed `DEC-0025`) before implementation; `docs/STATUS.md` §5 carries the proposed text and the option to split the Tier 2 sub-decisions.
- `docs/ui/DESIGN.md` already specifies an outlet switcher and announces switching; the implementation must preserve that contract and add the reset/loading/empty/error behavior in US-21. No new visual component is introduced here.

---

## 12. Unresolved Decisions

| ID | Decision | Recommendation | Status |
|---|---|---|---|
| D-13 | Migration rule for existing business-wide customer/vehicle rows | No backfill: reset/reseed (no real data). M1 split is the contingency | **Resolved 2026-11-29 — reset/reseed; no backfill** |
| D-14 | Destination product for a transfer | Require an existing active destination product; block otherwise | **Resolved 2026-11-29 — block; no auto-create** |
| D-15 | Transfer authorization/approval | Owner/Admin creates and posts in one step with audit | **Resolved 2026-11-29 — one step; no second approver in MVP** |
| D-16 | Access to a deactivated outlet's historical data | Owner-only read for reporting, DSR, and transfer-out; hidden from Cashier/Mechanic and mobile starts; no new order/stock-in/transfer-in (PRD AC21.13) | **Resolved 2026-11-29 — Owner-only read** |
| D-17 | Cross-outlet DSR locator | No locator in MVP; Owner searches outlet by outlet and records evidence | **Resolved 2026-11-29 — no locator** |
| — | Legacy outlet for no-order rows during a contingency migration | Founder names one outlet at migration time; rows stay flagged until reviewed | Only relevant if non-empty data appears |

No implementation may claim that the outlet model is live until P1–P7 are implemented and verified. A reset/reseed is allowed in development only; no production data exists to migrate.

---

*This ADR creates no application code, schema, migration, test, CI file, or dependency. Architecture baseline: `docs/adr/0001-stack-and-architecture.md`; product rules: `docs/product/PRD.md` 1.2-draft; personal-data treatment: `docs/product/personal-data.md`.*
