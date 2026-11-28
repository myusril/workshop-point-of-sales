# Decision Policy

| Field | Value |
| --- | --- |
| Status | **Draft** |
| Version | 0.1 |
| Date | 2026-11-26 |
| Applies to | The Workshop POS product, its data, and its operation |
| Policy owner | The buyer's product owner (named at handover) |
| Review | Review after the first 30 days, then quarterly; update the version and date rather than silently editing history |

This document is a working agreement for who decides what. It is not legal, tax, or accounting advice. Items marked as legal or personal-data decisions must be reviewed by the buyer's own counsel.

---

## 1. Purpose

A small team moves quickly when it knows which decisions it may make alone and which need a second person. This policy exists to:

- keep routine engineering work unblocked;
- prevent user-visible or irreversible changes from happening by accident inside a refactor;
- make the reasoning behind important decisions findable later;
- make sure legal, privacy, security, and spending decisions are made by the people accountable for them.

## 2. Scope

In scope:

- application code, tests, and internal tooling;
- database schema, migrations, and stored data;
- user-visible behavior, copy, and permissions;
- dependencies, licenses, and third-party assets;
- deployment, infrastructure, backups, and production access;
- personal data handling, retention, and third-party processors;
- any recurring or one-off spend.

Out of scope:

- the buyer's employment decisions, commercial pricing, and contracts with their own customers, except where the software must implement them;
- the seller's internal business after handover.

## 3. Principles

1. **Decide at the lowest tier that fully covers the impact.** A typo fix does not need a product-owner meeting; a production data deletion is not a pull-request comment.
2. **Reversible and invisible is Tier 1. Visible or persistent is Tier 2. Irreversible, legal, costly, production, or security-sensitive is Tier 3.**
3. **Silence is not approval.** A decision is approved only when the named approver records it in writing.
4. **A pull request is not an approval.** Reviewing code is not the same as accepting a user-visible behavior change or a production risk.
5. **When unsure, escalate one tier up.** The cost of a short conversation is lower than the cost of an accidental production change.
6. **Security and legal can veto.** A security or legal reviewer may stop a change regardless of tier. Resolve the objection or escalate to the owner.
7. **Record decisions, not just outcomes.** The log explains why, what was rejected, and what would reverse it.
8. **Decisions are append-only.** Do not rewrite a past decision; supersede it with a new entry and link both.
9. **Bundling is not allowed.** A Tier 2 or Tier 3 change must not ride along inside a Tier 1 refactor.
10. **Emergency changes still get a record.** Verbal approval followed by a written entry within one business day is acceptable; no record at all is not.

## 4. Decision tiers

### Tier 1 — Internal technical choices

**Decider:** the implementer.

**Consult:** whoever reviews the change; no approval required.

These choices do not change what a user sees, what data is stored, what a dependency costs, or how production behaves. The implementer may proceed and should state "Tier 1" plus a one-line reason in the pull request.

Examples for a POS:

- refactoring an internal module, renaming a private function, or moving code without changing behavior;
- adding or restructuring tests, fixtures, or test helpers;
- choosing a formatting, lint, or type-check rule within the project's existing toolchain;
- changing internal log messages, error codes, or trace fields that users do not see;
- adding documentation, comments, or a developer script;
- adding a database index in a migration that will be reviewed as Tier 2 before it runs against production (the local migration itself is Tier 1; applying it to production is not);
- a patch or minor dependency update that stays inside the approved license allowlist, keeps the lockfile strategy, and does not change a public API the product relies on;
- changing the order of steps inside CI, as long as the same checks still run and no secret or deployment behavior changes;
- adding a feature flag that defaults to off and is not exposed to users.

Tier 1 stops being Tier 1 when any of these becomes true:

- a user can see or feel the difference;
- the database stores a new kind of value, or existing values change meaning;
- a new dependency, vendor, account, or license appears;
- production needs a manual step, a restart outside the normal process, or elevated access;
- the change touches authentication, authorization, personal data, money, tax, or audit logs.

### Tier 2 — User-visible behavior or data-model changes

**Decider:** the buyer's product owner.

**Consult:** engineering lead; operations if a deployment or migration is involved; counsel if the change may affect tax, statutory receipts, or personal data (then treat it as Tier 3).

These changes alter what a cashier, workshop owner, or customer experiences, or they change the meaning or shape of stored data. They need a written proposal and a recorded approval before merge.

Examples for a POS:

- changing receipt or invoice layout, including which fields appear and in what order;
- changing rounding, discount display, or the order in which tax and discount are applied (if the result affects a statutory invoice or tax report, escalate to Tier 3);
- changing void, refund, or discount approval rules, or who can perform them;
- adding or removing a field on a customer, vehicle, product, sale, or payment record;
- a migration that backfills or rewrites existing rows;
- changing offline behavior in a way the cashier can observe, such as conflict resolution, queue order, or what happens when the connection returns;
- changing role permissions that are visible in the UI, even if the underlying authorization code is unchanged;
- changing Bahasa Indonesia UI copy, error messages, or empty states;
- adding a report, dashboard, or metric, or changing how an existing number is calculated;
- changing barcode scanning behavior, default page size, search semantics, or keyboard shortcuts;
- changing what appears in an export or printout;
- changing the retention period shown to users for their own history.

A Tier 2 proposal must include:

- the user-visible change, in one paragraph and with screenshots for UI work;
- acceptance criteria in Given/When/Then form;
- the data impact: what is read, written, migrated, or deleted;
- the migration and rollback plan, including a backup step if data is rewritten;
- the effect on offline use, printing, and existing records;
- the product owner's recorded approval and date.

### Tier 3 — Irreversible, legal, spend, production, or security changes

**Decider:** the owner (the person accountable for the business), with counsel and operations as needed.

**Never delegated to an implementer.** A Tier 3 change needs a written decision record before it happens, and for production changes a runbook and a verified backup.

Examples for a POS:

**Data and irreversibility**

- deleting production data, dropping a table or column, or truncating records;
- a destructive migration, a bulk update of live records, or a schema change that cannot be rolled back;
- deleting backups, shortening backup retention, or disabling point-in-time recovery;
- rewriting Git history, force-pushing a shared branch, deleting a repository, or deleting a release;
- transferring a domain or changing nameservers.

**Money, tax, and payments**

- changing tax calculation in a way that affects statutory invoices, tax reports, or the amount a customer pays;
- onboarding live QRIS, card acquiring, or another payment provider;
- switching payment providers or merchant accounts;
- changing refund, settlement, or reconciliation rules;
- any new recurring cost, paid tier, vendor, or cloud resource;
- changing the hosting region or a service tier that affects cost or data location.

**Personal data and legal**

- collecting a new category of personal data, or using existing data for a new purpose;
- changing the retention period, deletion procedure, or privacy notice;
- adding a subprocessor or transferring personal data outside Indonesia;
- responding to a data-subject request in a way that deletes or exports records;
- signing or changing a data processing agreement, SLA, warranty, or contract term;
- changing the product's license, or adding a dependency with a reciprocal license such as GPL, AGPL, LGPL, or SSPL;
- releasing the mobile app to a public store.

**Security and production**

- granting, changing, or revoking production access;
- changing authentication, session lifetime, password policy, or encryption;
- rotating or revoking a production key in a way that can interrupt service;
- disabling audit logging, reducing log retention, or turning off a security control;
- accepting a known security finding without a fix;
- deploying outside the documented window, or rolling back a live release;
- disclosing a security incident to customers or regulators.

A Tier 3 request must include:

- the decision, stated as a yes/no question;
- at least two options, including "do nothing";
- the blast radius: users, records, money, legal exposure, and security exposure;
- reversibility, and the exact rollback or compensating action;
- the cost, including recurring cost and who pays;
- the effective window and the person who will execute it;
- the approver's name and the approval date;
- counsel sign-off where the item is legal, tax, or personal-data related;
- a second reviewer for security-sensitive changes;
- the review date for any temporary exception. An exception without an expiry date is not approved.

## 5. Roles

| Role | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| Implementer / engineer | Decides | Proposes; implements after approval | May prepare the change; never approves it |
| Reviewer | Reviews for correctness | Reviews; may reclassify upward | Reviews technical safety |
| Product owner | Informed if relevant | **Decides** | Co-approves with the owner when user behavior is affected |
| Owner / founder | Informed | Informed | **Accountable approver** for spend, legal, and business risk |
| Operations / SRE | Informed | Consulted on deploy and migration | Approves production execution, backup, and rollback readiness |
| Counsel | — | Consulted if tax, statutory, or personal data is touched | **Sign-off required** for legal, tax, and personal-data items |
| Security reviewer | May review | Consulted if auth or data is touched | Can veto; approval required for security exceptions |

One person may hold more than one role in a small team. The roles still have to be exercised separately: the person who writes the change should not be the only person who approves a Tier 3 production action.

## 6. Escalation format

Use this format for any Tier 2 or Tier 3 request. One decision per request. Keep it short enough to read on a phone.

```text
DECISION REQUEST
ID:                 DEC-<number>
Date:
Requester:
Tier:               2 | 3
Decision needed by:          (date and time, with timezone)
Summary:            (one paragraph, plain language)
Options considered:
  1. <option> — cost, risk, reversibility
  2. <option> — cost, risk, reversibility
  3. Do nothing — consequence
Recommended option and why:
Affected users:
Affected data:
Money impact:                (one-off, recurring, who pays)
Legal / tax / privacy impact: (counsel required? yes/no)
Security impact:
Rollback or undo plan:
Approver(s):
Decision:
Decision date:
Rationale:
Follow-ups and owners:
Links:              (pull request, ADR, ticket, runbook)
```

Guidance:

- State the deadline. "As soon as possible" is not a deadline.
- If the request is urgent and the full decision cannot wait, propose the smallest reversible mitigation, get the on-call owner's approval, and record the full decision afterward. Do not make the irreversible part of the change during the emergency.
- If the requester cannot name the rollback, the request is not ready for Tier 3 approval.
- If the approver is unavailable, escalate to the owner or wait. Do not self-approve a Tier 3 change.

## 7. Decision log

Keep the log with the project, in this file or in the buyer's tracker. Every approved Tier 2 and Tier 3 decision gets an entry. Tier 1 decisions do not need a log entry unless they later turn out to be more consequential than expected.

Summary table:

| ID | Date | Tier | Decision | Context | Decider | Approver | Status | Link |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DEC-0001 | 2026-11-26 | 3 | Lock an identifier for 15 minutes after 5 consecutive failed logins | WP3 auth rate limiting (PRD AC2.2, NFR-007) | Founder | Founder | implemented | WP3 brief; WP3 implementation |
| DEC-0002 | 2026-11-26 | 3 | Passwords are at least 8 characters and contain a letter and a digit | WP3 credential policy (NFR-007) | Founder | Founder | implemented | WP3 brief; WP3 implementation |
| DEC-0003 | 2026-11-26 | 3 | The Owner role is provisioned only; the staff API cannot create or grant it | Prevent privilege escalation from the users screen (FR-001, FR-003) | Founder | Founder | implemented | WP3 brief; WP3 implementation |
| DEC-0004 | 2026-11-26 | 3 | Web sessions have a 12-hour absolute lifetime, in addition to the per-outlet idle timeout | Session lifetime is a Tier 3 security parameter (NFR-007, FR-070) | Founder | Founder | implemented | WP3 implementation |
| DEC-0005 | 2026-11-26 | 3 | Mobile bearer tokens expire after 30 days and can be revoked per device | Token lifetime is a Tier 3 security parameter (ADR-0001 §3.4) | Founder | Founder | implemented | WP3 implementation |
| DEC-0006 | 2026-11-26 | 2 | Outlet create/edit is Owner-only (`manage_outlets`), an explicit extension of Appendix A under FR-009 | Appendix A has no outlet CRUD row; FR-009 assigns it to the Owner | Product owner (reference-matching) | decision-reviewer | implemented | WP3 implementation |
| DEC-0007 | 2026-11-26 | 2 | Add an Owner-only "Buka kunci" action (audited) to clear a staff account's login lockout | A 5-request lockout DoS had no in-product recovery; an audited Owner action restores operations without changing any other role's permissions | Product owner | Founder | implemented | WP3 repair round |
| DEC-0008 | 2026-11-26 | 3 | The outlet idle timeout applies to the mobile bearer surface as well as the web cookie surface | FR-002/NFR-007 are not surface-scoped; the 30-day token TTL remains a separate absolute cap | Founder | Founder | implemented | WP3 repair round |
| DEC-0009 | 2026-11-26 | 3 | Login-attempt identifiers are retained for 30 days and then pruned | Identifier rows are personal data (PD-01) and grow from an unauthenticated path; 30 days supports abuse investigation | Founder | Founder | implemented | WP3 repair round |
| DEC-0010 | 2026-11-26 | 2 | Any role assigned to more than one active outlet may switch the active outlet | FR-001/FR-004 are normative and not role-limited; WP4+ must filter outlet-scoped reads by the session's active outlet | Product owner | Founder | implemented | WP3 repair round |
| DEC-0011 | 2026-11-26 | 3 | A bounded in-process per-IP throttle blocks 30 failed logins per 15 minutes; edge/IP throttling remains WP8 | The founder-approved unlock option also required an IP throttle; NAT-aware 30/15 keeps a shared office working | Founder | Founder | implemented | WP3 repair round 2 |
| DEC-0012 | 2026-11-27 | 2 | A payment row stores the money applied to the balance (not the cash tendered); change is `change_amount`; paid-total reads use `sum(amount)` | BR-009 defines balance due as total − sum(payments); the merged WP2 refund trigger requires refund amount = payment amount; WP5's `sum(amount − change)` was written before any payment existed | Product owner (reference-matching) | decision-reviewer | implemented | WP6 implementation; `vehicle-service.ts`, `customer-service.ts` read-site correction |
| DEC-0013 | 2026-11-27 | 2 | `PAID` is terminal except `VOID` per BR-007 (AC6.2's later completion is rejected); partially paid voids refund every tender; a pre-`PAID` correction that covers the total reaches `PAID`; edits may not drop the total below collected money | BR-007/AC8.1, BR-009, BR-008, and D-11 settle these; AC6.2's narrative conflicts with the transition table | Product owner (reference-matching) | decision-reviewer | implemented | WP6 implementation |
| DEC-0014 | 2026-11-27 | 2 | Keep an audited pre-`PAID` payment-row delete for Admin/Owner (beyond FR-048's method/amount/reference correction) and treat `SALINAN` as a print *attempt* | Duplicate or mis-keyed tenders need removal without voiding the sale; the browser cannot confirm paper output | Founder | Founder | implemented | WP6 design review; founder decision 2026-11-27 |
| DEC-0015 | 2026-11-27 | 2 | A Cashier may resolve an offline sync conflict by VOID with a reason and a recorded cash refund; OVERRIDE still needs `override_stock` (Admin/Owner) | PRD AC15.3 scopes void to a user *without* override permission, and AC15.5 puts conflict resolution on the Cashier's sync screen; Appendix A still governs normal order voids | Product owner (reference-matching) | decision-reviewer | implemented | WP6.1 implementation |
| DEC-0016 | 2026-11-27 | 2 | Offline sales above the cashier discount cap or with a device tax rate different from the outlet setting apply with local money and an audit row (`sync.discount_above_cap`, `sync.tax_rate_mismatch`), not a block | AC15.4/AC3.7 make paid money local-authoritative; ADR §3.6's conflict taxonomy is exhaustive and has no discount/tax code; blocking would strand an already-paid sale | Product owner (reference-matching) | decision-reviewer | implemented | WP6.1 implementation |
| DEC-0017 | 2026-11-27 | 2 | A 401/expired session clears read-only personal caches but preserves paid-but-unsynced sales; re-sign-in resumes sync with the same client keys | FR-006/PD-04 require clearing customer data on session end; BR-011 and the retention table keep the sync queue until confirmed, so deleting it would lose paid money | Product owner (reference-matching) | decision-reviewer | implemented | WP7 implementation |
| DEC-0018 | 2026-11-27 | 2 | Outlet switching is blocked while the active outlet has pending sales; queue rows are outlet-scoped, and other-outlet rows are surfaced rather than auto-failed | Founder approved the restriction 2026-11-27 as the safer attribution control despite FR-004's unconditional switching; the sync token is pinned to one outlet | Founder | Founder | implemented | WP7 implementation; founder decision 2026-11-27 |
| DEC-0019 | 2026-11-27 | 2 | The mobile app learns outlet policy from the newest server order and uses documented defaults (11% PPN, 58 mm, 0% cashier cap, 10-character void reason) until then; tax deviations remain server-audited per DEC-0016 | No mobile settings endpoint exists in WP3–WP7; all fallback values are PRD/FR-070 defaults, and the sale screen names the default source | Product owner (reference-matching) | decision-reviewer | implemented | WP7 implementation |
| DEC-0020 | 2026-11-27 | 2 | Destructive local sign-out requires a reason and purges the queue/PII caches; sign-out, PIN-forgot, and expiry make a best-effort server token revocation and delete exported receipt files | FR-006 and the retention table require local erasure; the server logout route already revokes a bearer token; exported receipt files contain customer PII | Product owner (reference-matching) | decision-reviewer | implemented | WP7 implementation |
| DEC-0021 | 2026-11-27 | 3 | Production builds fail closed unless the API URL is HTTPS; plain HTTP is allowed only in a development build for the emulator loopback | NFR-007 requires TLS for all traffic; founder approved the dev-only exception 2026-11-27 | Founder | Founder | implemented | WP7 implementation; founder decision 2026-11-27 |
| DEC-0022 | 2026-11-27 | 3 | The license report evaluates SPDX `OR` as a choice and records Expo-CLI `lightningcss` (MPL-2.0) as a build-only exception; review date 2027-05-31 | Expo 58 ships its CLI as a production dependency, but the toolchain is not bundled into the APK; MPL-2.0 is file-level copyleft and not in the prohibited set | Founder | Founder | implemented | WP7 implementation; founder decision 2026-11-27; `scripts/license-report.mjs` |
| DEC-0023 | 2026-11-28 | 2 | Ship a project-owned generic ESC/POS Bluetooth SPP transport for 58/80 mm printers now; the Epson ePOS SDK stays `REVIEW` and uninstalled | Founder chose `native_now` after the fallback-only question; multi-brand direct printing is the product goal | Founder | Founder | implemented | WP9 brief amendment 2026-11-28; `apps/mobile/modules/escpos-bluetooth/`; `docs/ui/a11y-audit.md` §5 |
| DEC-0024 | 2026-11-28 | 2 | Keep the existing env/static branding path (`logo_path`/URL); no in-app logo upload or schema change in WP9 | Buyer branding is already configurable per FR-071; an upload path is a separate schema/security change | Founder | Founder | implemented | WP9 brief 2026-11-28; `docs/STATUS.md` §5 |
| DEC-0025 | 2026-11-29 | 3 | All operational data, including customers and vehicles, is outlet-scoped; no central catalog or shared customer/vehicle master; history and reports are per outlet; existing data is reset/reseeded with no backfill (M1 split as contingency). Product direction approved; implementation not started | Founder multi-outlet direction; PRD 1.2-draft §2.5 (FR-072–FR-075, BR-006, BR-012, BR-013); ADR-0002 | Founder | Founder | approved | ADR-0002; PRD §2.5; `docs/STATUS.md` §5 |


Status values: `proposed`, `approved`, `rejected`, `implemented`, `reverted`, `superseded`.

Entry template:

```text
### DEC-<number> — <short title>

- Date:
- Tier:               2 | 3
- Status:             proposed | approved | rejected | implemented | reverted | superseded
- Requester:
- Decider:
- Approver(s):
- Context:            what problem or trigger led to this decision
- Options:            the options that were seriously considered
- Decision:           what was decided, in one or two sentences
- Rationale:          why this option, and why not the others
- Consequences:       what becomes easier or harder, and what is now forbidden
- Rollback:           how to undo it, or "not reversible"
- Follow-ups:         owner and date for each open action
- Links:              pull request, ADR, runbook, evidence
- Supersedes:         DEC-<number>, if any
```

### DEC-0001 — Lockout after five failed logins

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: engineering (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: PRD AC2.2 requires rate limiting after five consecutive failures; the duration was not specified.
- Options: 5 minutes (faster recovery, weaker resistance); 15 minutes (chosen); 30 minutes (stronger, more counter friction).
- Decision: Five consecutive failures lock the identifier for 15 minutes; a success or expiry resets the streak.
- Rationale: Slows guessing without blocking a full shift; the Owner can restore a staff account.
- Consequences: Locked staff wait or ask the Owner; attempts are recorded without the password.
- Rollback: Change the policy constant and its tests; no data migration.
- Follow-ups: Keep the lockout copy in Bahasa Indonesia in sync.
- Links: WP3 brief, `packages/auth/src/rbac.ts`, `packages/auth/src/login-attempts.ts`.
- Supersedes: none

### DEC-0002 — Password composition policy

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: engineering (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: Better Auth defaults to a minimum length; the product needed an explicit staff-credential policy.
- Options: 8 characters only (upstream default); 8 characters with a letter and a digit (chosen); 12 characters with composition.
- Decision: Minimum 8 characters, at least one letter and one digit, maximum 256. Hashing stays with Better Auth's adaptive salted default.
- Rationale: Blocks the weakest passwords without inventing a proprietary hashing path.
- Consequences: Provisioning and staff creation reject non-conforming temporary passwords.
- Rollback: Change the contract schema and tests; existing hashes remain valid.
- Follow-ups: None.
- Links: WP3 brief, `packages/contracts/src/auth.ts`, `packages/contracts/src/users.ts`.
- Supersedes: none

### DEC-0003 — Owner role is provisioned only

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: engineering (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: FR-001 lists Owner as a role, and FR-009 gives staff management to the Owner; granting Owner from the staff API would allow accidental or malicious escalation.
- Options: Allow Owner creation with audit; restrict the Owner role to the provisioning path (chosen).
- Decision: The users API/UI can create and assign Admin, Cashier, and Mechanic only. Owner accounts come from the provisioning path; Owner rows cannot be deactivated or re-roled through staff management.
- Rationale: Keeps the highest privilege out of routine UI flows; provisioning remains a deliberate operator action.
- Consequences: A second owner requires the provisioning path; support must document that step.
- Rollback: Add the Owner role to the assignable set with an explicit approval; no schema change.
- Follow-ups: Document the Owner provisioning step for the buyer.
- Links: WP3 brief, `packages/contracts/src/users.ts`, `packages/auth/src/users.ts`.
- Supersedes: none

### DEC-0004 — Absolute web-session lifetime

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: engineering (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: FR-070 configures an idle timeout per outlet (default 30 minutes). A stolen or shared browser session also needs an absolute cap independent of activity.
- Options: 8 hours (one shift); 12 hours (chosen); 24 hours (more convenience, higher shared-device risk).
- Decision: A web session can live at most 12 hours from creation even with continuous activity; inactivity still ends it at the outlet's configured timeout.
- Rationale: Covers a long shift plus overtime while forcing a daily re-authentication.
- Consequences: Staff sign in again after 12 hours; no data migration.
- Rollback: Change `POLICY.absoluteSessionHours` and its tests.
- Follow-ups: Keep the CMS/ops note aligned if the shift model changes.
- Links: WP3 implementation, ADR-0001 §3.8, PRD NFR-007.
- Supersedes: none

### DEC-0005 — Mobile bearer token lifetime

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: engineering (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: The Android app needs a bearer token that survives offline periods but can be revoked; ADR-0001 fixes the hashed-at-rest design but not the lifetime.
- Options: 7 days; 30 days (chosen); 90 days.
- Decision: Device tokens expire after 30 days. Only the SHA-256 digest is stored; Owner/Admin and the user can revoke a device; logout revokes immediately.
- Rationale: Balances counter reliability with a bounded misuse window.
- Consequences: Devices re-authenticate monthly; revocation takes effect on the next request.
- Rollback: Change the token TTL constant; existing tokens keep their stored expiry.
- Follow-ups: WP7 must handle expiry by prompting an online re-login and clearing its outbox state safely.
- Links: WP3 implementation, ADR-0001 §3.4, PRD NFR-007.
- Supersedes: none

### DEC-0006 — Outlet management permission

- Date: 2026-11-26
- Tier: 2
- Status: implemented
- Requester: engineering (WP3)
- Decider: Product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: PRD Appendix A is the normative permission matrix, but it has no row for outlet creation or editing. FR-009 says the Owner creates and edits outlets.
- Options: Reuse the Owner-only settings row; add an explicit Owner-only `manage_outlets` action (chosen).
- Decision: `manage_outlets` is Owner-only. Admin, Cashier, and Mechanic cannot list, create, or edit outlets through management APIs; the session still carries outlet names for display and switching.
- Rationale: Keeps Appendix A unchanged while making FR-009 testable and explicit.
- Consequences: Outlet CRUD is audited and Owner-only; a future matrix change requires a new decision.
- Rollback: Remove the action and map outlet CRUD to `manage_settings`; no data change.
- Follow-ups: Add the row to Appendix A at the next PRD revision.
- Links: WP3 implementation, PRD FR-009, `packages/auth/src/rbac.ts`.
- Supersedes: none

### DEC-0007 — Owner unlock for a locked staff account

- Date: 2026-11-26
- Tier: 2
- Status: implemented
- Requester: engineering (WP3)
- Decider: Product owner
- Approver(s): Founder
- Context: A known identifier can be locked with five wrong passwords, and there was no in-product recovery short of waiting or direct database access.
- Options: Owner-only audited unlock; per-IP throttle only; accept with a manual SQL runbook.
- Decision: The Owner can clear a staff account's login-attempt rows from the users screen. The action is audited with actor, target, and reason; no other role gains it.
- Rationale: Restores operations quickly while keeping the 5-failure lock and leaving the permission matrix otherwise unchanged.
- Consequences: A new Owner-only action appears in the staff screen; it cannot unlock the Owner account if the Owner is themselves locked (wait for expiry or use the documented recovery path).
- Rollback: Remove the route/UI and the audit action; login attempts remain.
- Follow-ups: Add the action to the next PRD Appendix A revision.
- Links: WP3 repair round, `packages/auth/src/users.ts`, `apps/web/app/api/v1/users/[id]/unlock`.
- Supersedes: none

### DEC-0008 — Mobile bearer idle timeout

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: architecture review (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: The web session enforced the outlet idle timeout, but the bearer path only had a 30-day TTL; FR-002 and NFR-007 are not surface-scoped.
- Options: Enforce the idle timeout on bearer requests (chosen); exempt mobile and record the exemption.
- Decision: A bearer request whose last use exceeds the active outlet's idle timeout is rejected and the device token is revoked. The 30-day TTL remains.
- Rationale: Closes the silent gap; the offline outbox is unaffected because sync is an online write and can prompt re-authentication.
- Consequences: WP7 must handle an idle-revoked token by prompting an online re-login and keeping queued data safe.
- Rollback: Remove the idle comparison from the bearer path; the TTL remains.
- Follow-ups: WP7 re-auth UX; keep the idle copy in Bahasa Indonesia.
- Links: WP3 repair round, PRD FR-002/NFR-007, ADR-0001 §3.4.
- Supersedes: none

### DEC-0009 — Login-attempt retention

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: security/architecture review (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: `login_attempts` stores attacker-supplied email/username/phone identifiers and had no retention or cap.
- Options: 24 hours; 30 days (chosen); 90 days.
- Decision: Keep attempt rows for 30 days, prune touched keys on each login, and run a bounded global prune of rows older than 30 days.
- Rationale: Enough history for abuse investigation while bounding personal-data retention and table growth.
- Consequences: Older attack patterns are no longer queryable; the lock window itself is only 15 minutes.
- Rollback: Change the retention constant and the prune helper.
- Follow-ups: WP8 adds an edge/IP throttle for cross-identifier floods.
- Links: WP3 repair round, PD-01, `packages/auth/src/login-attempts.ts`.
- Supersedes: none

### DEC-0010 — Multi-outlet scoped staff may switch outlets

- Date: 2026-11-26
- Tier: 2
- Status: implemented
- Requester: architecture review (WP3)
- Decider: Product owner
- Approver(s): Founder
- Context: FR-001 and FR-004 allow any staff member to have multiple outlet assignments and to switch the active outlet; the WP3 brief only required the Owner case, and the guard initially denied scoped roles.
- Options: Allow switching for any role with more than one assigned active outlet (chosen); restrict scoped roles to exactly one outlet.
- Decision: The active-outlet switch is available to any authenticated role with more than one active outlet. A single-outlet user gets no switcher; an out-of-scope target is denied and audited.
- Rationale: Follows the normative PRD without changing the permission matrix.
- Consequences: WP4+ outlet-scoped reads must filter by the session's active outlet, not the full assigned list.
- Rollback: Restrict switching to Owner/Admin and enforce single-outlet assignment for scoped roles.
- Follow-ups: WP4 query helpers must consume `activeOutletId` for `O`-scoped actions.
- Links: WP3 repair round, PRD FR-001/FR-004, `packages/auth/src/guard.ts`.
- Supersedes: none

### DEC-0011 — Bounded per-IP login throttle

- Date: 2026-11-26
- Tier: 3
- Status: implemented
- Requester: security review (WP3)
- Decider: Founder
- Approver(s): Founder
- Context: The Founder's lockout-recovery choice bundled an Owner unlock with a per-IP attempt limit. The account-keyed lockout still allowed a caller rotating identifiers to spend the whole credential budget from one address.
- Options: In-process NAT-aware 30 failures / 15 minutes (chosen); 20 or 50 per 15 minutes; defer to an edge/reverse-proxy throttle.
- Decision: The public login route checks a bounded in-process per-IP counter before account resolution. The 30th failure blocks that address for 15 minutes with `RATE_LIMITED` and a countdown; successes do not reset it; the map is capped and time-pruned and never stores an IP in the database or logs. Edge/IP throttling across multiple app replicas remains WP8.
- Rationale: Closes the rotating-identifier half of the founder-approved control without penalising a normal shared office NAT.
- Consequences: A single aggressive client address is blocked for 15 minutes; a multi-process deployment needs the WP8 edge throttle for cross-replica coverage.
- Rollback: Remove the throttle module and its route wiring; the account lockout remains.
- Follow-ups: WP8 edge/IP throttle and monitoring; keep the Bahasa countdown copy.
- Links: WP3 repair round 2, `packages/auth/src/ip-rate-limit.ts`, `apps/web/lib/auth/http.ts`.
- Supersedes: none

Log rules:

- Append only. Correct a mistake by adding a new entry that supersedes the old one and explains the correction.
- A Tier 3 entry records the rollback and the review date. A temporary exception records its expiry.
- Link evidence, not secrets. Never paste a credential, token, or personal record into the log.
- The log is part of the handover. The buyer's team should be able to read it without asking the seller what happened.

Illustrative entry (not a real decision):

```text
### DEC-9999 (illustrative, not a real decision) — Keep tax rounding at the line level

- Date: 2026-11-26
- Tier: 2
- Status: approved
- Requester: engineering
- Decider: product owner
- Approver(s): product owner
- Context: receipts showed a one-rupiah difference from the workshop's manual calculation.
- Options: round per line; round at invoice total; keep the current per-line behavior and document it.
- Decision: keep per-line rounding and add a printed note explaining the total.
- Rationale: matches the existing tax report and avoids changing historical totals.
- Consequences: the printed total can differ by one rupiah from a manual sum.
- Rollback: revert the receipt template change; no data migration involved.
- Follow-ups: update the cashier guide (owner: product owner).
- Links: pull request and screenshots in the handover evidence.
- Supersedes: none
```


### DEC-0012 — Payment rows carry applied money

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP6)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: WP6 must record split payments, cash change, and whole-order refunds. BR-009 defines balance due as `total − sum(payments)` and AC7.4 stores change separately; the merged WP2 refund trigger requires a refund amount to equal its payment amount.
- Options: (a) store the tendered cash and subtract change in every read; (b) store applied money and keep change in `change_amount`.
- Decision: option (b). A cash tender above the balance is stored as the applied amount plus the returned change; receipts print the tendered figure (`amount + change`); refunds reverse `amount`.
- Rationale: only (b) keeps `sum(payments) = total` at `PAID` and makes a whole-order refund return exactly the retained money. Option (a) over-refunds by the change amount and needs every caller to remember the subtraction.
- Consequences: paid-total aggregates read `sum(payments.amount)`. The two WP5 read sites that subtracted change (`vehicle-service.ts`, `customer-service.ts`) were corrected to `sum(amount)` — a cross-ownership change ratified by this entry. New code must not reintroduce `amount − change`.
- Rollback: revert the two read sites and the WP6 payment/receipt writers together; stored payment rows would need a data migration, so the convention is effectively one-way once real sales exist.
- Follow-ups: WP8 reports and CSV exports must use `sum(amount)` and subtract refunds; WP7's offline sink must send applied money (owner: WP8/WP7 leads).
- Links: WP6 brief; AGENTS.md "Payment rows carry applied money"; WP6 integration tests for cash change, split payment, and paid void refunds.
- Supersedes: none

### DEC-0013 — Settlement, void, and correction invariants for orders

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP6)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: AC6.2 describes an order paid while in progress and "later completed", but BR-007's transition table has no `PAID → COMPLETED` and AC8.1 requires rejecting every pair outside the table. Partially paid orders can also be voided, and payment correction (D-11) can bring an order to a zero balance.
- Options: (a) allow `PAID → COMPLETED` as a benign extra edge; (b) keep BR-007 literal and prove exactly-once settlement by rejecting the later completion; (c) block voiding until payments are removed.
- Decision: option (b). `PAID` is terminal except `VOID`; stock settles at the earlier of `COMPLETED`/`PAID` through WP4's idempotent ledger write inside the order's transaction. A void refunds every recorded tender, including a partially paid order. A pre-`PAID` correction that covers the total sets `PAID`, `paid_at`, the timeline event, and stock. Line/header edits are rejected when the new total would fall below money already collected.
- Rationale: BR-007 and AC8.1 are the normative table and the rejection rule; AC6.2's exactly-once invariant is satisfied at the earlier settlement point. Refunding every tender is the only way a voided, partially paid sale leaves the drawer and the report honest. Rejecting an under-total edit is the only option without partial refunds (BR-008).
- Consequences: no partial refunds exist; a mis-keyed cash amount is corrected before `PAID`, never after. A PRD errata at the next revision should align AC6.2's wording with BR-007.
- Rollback: revert the relevant service paths and tests; no schema change is involved, but a migrated dataset with settled `PAID` orders must not be reopened casually.
- Follow-ups: PM adds the AC6.2 errata note (owner: product manager); WP8 excludes `VOID` orders from sales totals and uses refund rows for expected cash (owner: WP8 lead).
- Links: WP6 brief; PRD BR-005/BR-007/BR-008/BR-009; WP6 integration tests for partial void, correction-to-PAID, rollback, and under-total edits.
- Supersedes: none

### DEC-0014 — Pre-`PAID` tender deletion and `SALINAN` semantics

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP6)
- Decider: Founder
- Approver(s): Founder
- Context: FR-048 lists method/amount/reference correction but not row deletion, yet a duplicate tender is a real counter mistake. Separately, the browser print path cannot prove that paper was produced, so the reprint stamp's meaning had to be chosen.
- Options: (a) restrict pre-`PAID` fixes to correction only; (b) keep an audited delete for Admin/Owner. For the stamp: (c) mark the next print attempt; (d) require a manual "printed" confirmation.
- Decision: option (b) and (c). Admin/Owner may delete a pre-`PAID` payment row with a reason and a before/after audit entry; the order lock keeps the balance consistent. `SALINAN` marks a repeat print attempt, and the first attempt of a document is the original.
- Rationale: (b) handles duplicate tenders without voiding the whole sale and keeps the audit trail; (c) is the only honest signal a browser can produce, and it never changes a figure.
- Consequences: post-`PAID` tenders stay immutable (the DB trigger and the service refuse); deletion is whole-row only, never a partial refund. A cashier who cancels the print dialog still consumes one attempt.
- Rollback: remove the DELETE route/handler and the dialog action; the stored audit rows remain append-only.
- Follow-ups: WP8 may add a "sudah tercetak" confirmation if the buyer wants confirmed-print tracking (owner: WP8 lead).
- Links: WP6 brief; founder decision 2026-11-27; WP6 payment tests.
- Supersedes: none

### DEC-0015 — A Cashier may void an offline sync conflict (not a normal order)

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP6.1)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: Appendix A gives Cashier `void_unpaid = N` and `void_paid = N`, but PRD AC15.3 says "Given no override permission, When the user chooses to void the offline sale with a reason", and AC15.5 places unresolved conflicts on the Cashier's sync screen. The queued sale was never a server-side order when the conflict resolves.
- Options: (a) require `void_unpaid` (Admin/Owner), stranding a Cashier-only shift; (b) gate the sync-conflict void on `create_sale`, leaving normal order voids unchanged.
- Decision: option (b). `POST /api/v1/sync/[clientKey]/resolve` requires `override_stock` for `OVERRIDE` and `create_sale` for `VOID`; the void records payment rows plus per-tender refunds and no stock decrement. A Mechanic is denied and audited. `voidOrder` still requires `void_unpaid`/`void_paid`.
- Rationale: AC15.3's precondition is unsatisfiable under an Admin/Owner-only reading (both hold `override_stock`), and AC15.5 assigns the resolution surface to the Cashier. The narrower action is recorded in the audit log with the resolving actor and reason.
- Consequences: a Cashier can void a queued offline sale in their outlet without the Owner re-authentication that a paid server-side order requires; this is limited to unresolved sync conflicts and is audited. Normal voids are unaffected.
- Rollback: change the `VOID` gate back to `void_unpaid`; the conflict row and audit trail remain append-only.
- Follow-ups: the WP7 sync screen must label the action as voiding a queued sale and require a reason; Owner reporting may surface these refunds with the day report (WP8).
- Links: PRD AC15.3/AC15.5, Appendix A; ADR-0001 §3.6; WP6.1 sync tests.
- Supersedes: none

### DEC-0016 — Offline discount-cap and tax-rate deviations are audited, not blocked

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP6.1)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: FR-032 requires an Admin/Owner for a discount above the cashier cap, and FR-070 makes tax a per-outlet setting. An offline sale is already paid when it syncs, AC15.4 makes the paid money local-authoritative, and ADR §3.6 declares the conflict taxonomy exhaustive with no discount or tax code.
- Options: (a) reject the sale and strand the paid transaction; (b) apply it with local money and append an audit row naming the deviation; (c) silently apply it.
- Decision: option (b). `applyOfflineSale` writes `sync.discount_above_cap` (cap, subtotal, discount, whether the actor holds `override_discount`) and `sync.tax_rate_mismatch` (device rate, outlet setting, total) inside the order transaction.
- Rationale: (a) contradicts AC15.4 and the no-silent-loss invariant; (c) removes the evidence an Owner needs. The audit rows keep the deviation reviewable without rewriting the price the customer paid.
- Consequences: an offline discount or tax-rate abuse is visible to the Owner after the fact rather than blocked at the counter. Online order entry still enforces the cap and the setting immediately.
- Rollback: remove the two audit branches; the order figures stay unchanged because they were never derived from these checks.
- Follow-ups: WP8 day-report reconciliation should surface both audit actions, like `CASH_REPORTING` (owner: WP8 lead).
- Links: PRD AC15.4/AC3.7, FR-032, FR-070, BR-003; ADR-0001 §3.6; WP6.1 sync tests.
- Supersedes: none


### DEC-0017 — Session end clears personal caches but keeps paid offline sales

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP7)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: FR-006 and the personal-data retention table require customer data to be cleared on session end; BR-011 and the same table keep the device sync queue until sync is confirmed. A 401 during sync previously wiped the queue.
- Options: (a) purge everything on 401; (b) keep everything; (c) clear read-only personal caches, keep the queue, and require sign-in to resume.
- Decision: option (c). `handleUnauthorised` clears cached customers/vehicles/history/orders and the session, keeps `local_orders`/`outbox`, and reports the pending count. Only the explicit destructive sign-out purges the queue.
- Rationale: money already taken is a fact; deleting it creates a silent business loss. The queue remains inaccessible behind the sign-in gate and syncs with the same client keys.
- Consequences: same-outlet staff can see a predecessor's queued sale after re-signing in; the server attributes the applied order to the syncing token. Recorded as a minimization/attribution limit.
- Rollback: purge the queue on 401; loses unsynced sales, so this is not recommended.
- Follow-ups: WP8 may add per-actor queue display controls.
- Links: PRD FR-006, BR-011; WP7 sync tests.
- Supersedes: none

### DEC-0018 — Outlet switching waits for the current outlet's queue

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP7)
- Decider: Founder
- Approver(s): Founder
- Context: FR-004/DEC-0010 allow multi-outlet staff to switch freely, but a mobile bearer token is pinned to one outlet and the server attributes a synced sale to the token that sends it.
- Options: (a) keep switching unconditional and add cross-outlet sync machinery; (b) block switching while the current outlet has pending/failed/conflicted sales; (c) drop other-outlet rows.
- Decision: option (b). Switching is refused with the pending count; queue rows are outlet-scoped, other-outlet rows are counted and surfaced with "ganti ke outlet tersebut", and the sync engine skips them rather than failing them.
- Rationale: prevents wrong-outlet attribution without losing any paid sale. The founder approved the restriction on 2026-11-27.
- Consequences: a cashier may wait for connectivity before switching; the screen explains why. Other-outlet rows remain until that outlet is active again.
- Rollback: remove the pending-count guard; rows would then 403 and become permanent failures, so the guard is the safer state.
- Follow-ups: a future server field could carry the originating outlet per queued sale and remove the restriction.
- Links: PRD FR-004; DEC-0010; WP7 sync tests.
- Supersedes: none (narrows DEC-0010 for the mobile offline queue)

### DEC-0019 — Mobile outlet policy is learned from server orders

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP7)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: WP3–WP7 expose no mobile settings endpoint, but an offline sale needs the outlet tax rate, paper width, cashier cap, and void-reason minimum.
- Options: (a) add a settings API in WP7 (outside its ownership); (b) hard-code values; (c) learn from the newest server order and use documented defaults until then.
- Decision: option (c). The newest order detail and every applied sale refresh the local snapshot; defaults are 11% PPN, 58 mm, 0% cashier cap, 10 characters. The sale screen names the default source, and WP6.1 audits tax-rate deviations.
- Rationale: uses an existing endpoint without crossing ownership boundaries; every fallback is a documented server default.
- Consequences: a fresh device with no orders uses defaults until the first online cache refresh; a configured non-default tax is audited when a sale syncs.
- Rollback: add a settings API in WP8 and replace the learner.
- Follow-ups: WP8 settings API should expose the snapshot directly.
- Links: PRD FR-033/FR-070, BR-002, D-2; DEC-0016.
- Supersedes: none

### DEC-0020 — Local destructive sign-out and receipt-file erasure

- Date: 2026-11-27
- Tier: 2
- Status: implemented
- Requester: engineering (WP7)
- Decider: product owner (reference-matching)
- Approver(s): decision-reviewer
- Context: DESIGN §7.7 requires a reason for the last-resort sign-out; FR-006 requires local erasure; receipt exports contain customer names, plates, and amounts.
- Options: (a) allow silent sign-out; (b) require a reason, purge the queue and caches, best-effort revoke the token, and delete exported receipt files.
- Decision: option (b). The screen requires a 10-character reason and names the loss; exported files live in one cache directory, are deleted after share, and are swept on sign-out/expiry/PIN-forgot/outlet switch.
- Rationale: keeps the erasure claim honest and narrows token exposure.
- Consequences: the reason is UI-only (no server audit endpoint for logout); offline revocation leaves the server token until its TTL. Recorded as limits.
- Rollback: remove the reason gate and file sweep; weakens FR-006.
- Follow-ups: WP8 decides whether a local audit trail is needed.
- Links: DESIGN §7.7; PRD FR-006; ADR-0001 §3.4.
- Supersedes: none

### DEC-0021 — Production HTTPS, development loopback HTTP

- Date: 2026-11-27
- Tier: 3
- Status: implemented
- Requester: engineering (WP7)
- Decider: Founder
- Approver(s): Founder
- Context: NFR-007 requires TLS for all traffic; the emulator needs a plain-HTTP loopback during development.
- Options: (a) require HTTPS everywhere; (b) fail closed in production and allow HTTP only under `__DEV__`.
- Decision: option (b), approved 2026-11-27. `validateApiBaseUrl` rejects non-HTTPS when not in a development build; a release build with no URL or an `http://` URL throws.
- Rationale: no end-user exposure; keeps daily emulator testing practical.
- Consequences: release builds must set `EXPO_PUBLIC_API_URL` to an HTTPS endpoint; Caddy terminates TLS.
- Rollback: remove the `__DEV__` branch and require HTTPS in development too.
- Follow-ups: document the TLS endpoint in the buyer runbook (WP9).
- Links: PRD NFR-007; README mobile section.
- Supersedes: none

### DEC-0022 — SPDX OR and the Expo-CLI license exception

- Date: 2026-11-27
- Tier: 3
- Status: implemented
- Requester: engineering (WP7)
- Decider: Founder
- Approver(s): Founder
- Context: Expo 58 ships `@expo/cli` as a production dependency, so the lockfile marks `lightningcss` (MPL-2.0) and `node-forge` (`BSD-3-Clause OR GPL-2.0`) as runtime even though neither is bundled into the APK.
- Options: (a) fail the gate and block WP7; (b) evaluate SPDX `OR` as a choice and record the Expo-CLI CSS transform as build-only; (c) ignore the findings.
- Decision: option (b), approved 2026-11-27. The exception is name+license scoped (`lightningcss` + `MPL-2.0`) and documented in the inventory; review date **2027-05-31** or at the next Expo upgrade, whichever comes first.
- Rationale: BSD-3-Clause is permissive; MPL-2.0 is file-level copyleft and not in the prohibited set; no MPL source or binary ships in the APK.
- Consequences: the dev/optional review buckets still do not hard-fail a forbidden license; WP1/WP8 must close that latent gap before handover.
- Rollback: remove the exception and the OR handling; the gate fails until the Expo dependency graph changes.
- Follow-ups: WP1/WP8 forbidden-license hard fail in every bucket.
- Links: `docs/ops/license-inventory.md` §6; `scripts/license-report.mjs`; founder decision 2026-11-27.
- Supersedes: none

### DEC-0023 — Ship generic ESC/POS Bluetooth printing now

- Date: 2026-11-28
- Tier: 2
- Status: implemented
- Requester: founder (WP9 handover)
- Decider: Founder
- Approver(s): Founder
- Context: WP9 was scoped as handover-only with a PDF/share fallback. The founder asked whether the app could print directly to multiple 58/80 mm thermal-printer brands and chose to include that capability in this delivery instead of deferring it.
- Options: (a) fallback-only and defer native printing; (b) add the Epson ePOS SDK; (c) ship a project-owned generic ESC/POS transport over Android Bluetooth SPP.
- Decision: option (c). The app includes a small local Expo module (`apps/mobile/modules/escpos-bluetooth`) that lists bonded printers, writes the existing ESC/POS bytes over SPP, and exposes a printer picker. No third-party printer SDK is installed.
- Rationale: standard SPP/ESC-POS covers mainstream 58/80 mm printers without Epson's SDK terms or a large vendor payload; the `PrinterTransport` seam and share/PDF fallback remain, so the change is bounded.
- Consequences: the mobile app now requests `BLUETOOTH_CONNECT` (plus legacy install-time permissions) and lists bonded devices; pairing stays in Android Settings. Real-device printing, TalkBack, and per-model alignment are **NOT VERIFIED** until the buyer's pilot.
- Rollback: remove the printer picker wiring and the local module; the existing share/PDF channels keep working. No data migration.
- Follow-ups: buyer pilot on its printers (owner: buyer; before go-live); record the tested-model list (D-9).
- Links: WP9 brief amendment 2026-11-28; `docs/ops/handover-evidence.md` §WP9A; `docs/ui/a11y-audit.md` §5.
- Supersedes: none

### DEC-0024 — Keep the existing branding path

- Date: 2026-11-28
- Tier: 2
- Status: implemented
- Requester: founder (WP9 handover)
- Decider: Founder
- Approver(s): Founder
- Context: FR-071 requires buyer-configurable branding. The shipped implementation uses `businesses.product_display_name` and `logo_path` (URL or static path), audited and Owner-only; an in-app logo upload would need storage, validation, and a schema change.
- Options: (a) keep the env/static path; (b) add schema/upload support in WP9.
- Decision: option (a). WP9 verifies the existing path and documents the buyer configuration; no schema or upload change.
- Rationale: no new storage/security surface in a handover branch; the current path already satisfies the reference requirement.
- Consequences: the buyer sets the logo as a URL/path and the product display name; in-app upload remains a future work package.
- Rollback: none needed; adding upload later is additive but needs its own decision and migration.
- Follow-ups: buyer supplies name/logo and re-checks contrast if the accent changes (DESIGN §10).
- Links: `docs/STATUS.md` §5; FR-071; WP9 brief.
- Supersedes: none

### DEC-0025 — Multi-outlet independent data (outlet-scoped operational records)

- Date: 2026-11-29
- Tier: 3
- Status: approved
- Implementation: not started. This entry records an approved product direction only; no schema, migration, backfill, API, UI, mobile cache, report, transfer workflow, or test has been delivered.
- Requester: founder (multi-outlet product direction)
- Decider: Founder
- Approver(s): Founder
- Context: One workshop business may operate several outlets. The delivered model (WP1–WP9) keeps customers and vehicles as business-level master data: the normalized plate is unique across the whole business and Owner/Admin see business-wide vehicle history. The founder chose to make each outlet an independent workspace, which changes stored-data ownership, uniqueness, personal-data exposure, history/report scope, and the set of cross-outlet operations. ADR-0002 records the target model and resolves D-13–D-17; PRD 1.2-draft carries the amended requirements.
- Options: (a) keep the business-wide customer/vehicle master with outlet-scoped orders (status quo); (b) outlet-owned customers/vehicles with per-outlet plate uniqueness and history, per-outlet reports, and manual stock transfer as the only cross-outlet operation (chosen); (c) a consolidated all-outlet dashboard with per-outlet detail; (d) a central catalog with per-outlet stock. ADR-0002 §6 records A1–A7 and why each alternative was rejected.
- Decision: option (b), approved for product direction on 2026-11-29. All operational data — including customers, vehicles, and vehicle history — is owned by exactly one outlet. There is no central catalog and no shared customer/vehicle master; the normalized plate is unique per outlet (`(outlet_id, normalized_plate)`), and the same person or plate may exist independently at each outlet as separate records with separate histories. History and every report/export are outlet-scoped for every role, including Owner and Admin, who must switch the active outlet. The single deliberate cross-outlet operation is an authorized, audited manual stock transfer. Existing data is reset/reseeded with no backfill because no real or staging data exists; the M1 split in ADR-0002 §7 remains the contingency for a non-empty dataset.
- Rationale: each outlet must be an independent workspace so one branch's staff cannot read or change another branch's customers, vehicles, orders, stock, or reports; per-outlet figures stay unambiguous; and no new infrastructure, service, or sync channel is required. Option (a) keeps the shared master that exposes one outlet's records to another; (c) creates a total staff cannot reconcile to one outlet and complicates authorization; (d) reintroduces a central source of truth with propagation rules.
- Consequences: customers and vehicles gain an outlet owner; the business-wide plate constraint and business-wide vehicle-history reads become defects once P1–P3 land. Owner/Admin lose a combined history and switch outlets instead. The same customer or plate at two outlets is two records with independent data (accepted duplication). Every read path must carry an active-outlet predicate; a missing predicate is a cross-outlet leak. Reports and CSV exports resolve exactly one outlet. Personal-data export, anonymization, and DSR search act per outlet record.
- Rollback: revert to the business-wide customer/vehicle master before any outlet-scoped rows exist. After P1 ships, reversal needs a data merge/backfill decision, so the direction is effectively one-way once outlet-owned rows exist. No production data exists today; the development database is reset/reseeded.
- Follow-ups: P1 (schema/constraints) and P2 (data preparation) are **sensitive** and each needs its own brief with `security-reviewer`; P3–P7 follow ADR-0002 §9, each with its own brief. `docs/plan/work-packages.md` marks the WP1–WP9 business-wide plate/history wording as superseded and records the P1–P7 plan; `docs/STATUS.md` §5 points here. Owner: engineering lead; before any implementation.
- Links: `docs/adr/0002-multi-outlet-independent-data.md`; PRD 1.2-draft §2.5, §4.1, US-21 (FR-072–FR-075, BR-006, BR-012, BR-013); `docs/STATUS.md` §5; `docs/plan/work-packages.md` §2b.
- Supersedes: none (amends the business-wide plate and history rules recorded in PRD 1.1-draft and ADR-0001 §1.1)

## 8. Suggested turnaround

These are defaults for a small team; the buyer may replace them.

| Tier | Target |
| --- | --- |
| Tier 1 | No wait; decide while working |
| Tier 2 | Decision within 2 business days; urgent user-facing regressions can be mitigated first and approved the same day |
| Tier 3 | Planned with enough lead time for counsel and operations; emergencies use the on-call owner and a written record within 1 business day |

If a decision will miss its target, say so before the deadline and state the interim behavior. Silence past a deadline does not authorize the change.

## 9. Anti-patterns

- Approving a production migration in a pull-request comment that only discusses code style.
- Calling a change "just a refactor" when it changes a receipt, a total, a permission, or a stored field.
- Bundling a vendor switch, a license change, or a data deletion into an unrelated feature branch.
- Treating a security exception as permanent because nobody set an expiry date.
- Recording the decision after the deployment, with the rationale reverse-engineered to match what happened.
- Editing an old log entry instead of superseding it.
- Using a personal account for a shared service, then calling that "ownership transfer".
- Relying on chat memory as the only record of a Tier 3 approval.

## 10. Conflicts and reclassification

- If two people disagree about the tier, the higher tier applies until the disagreement is resolved.
- Any reviewer may reclassify a change upward. The implementer may ask the product owner or owner to confirm, but the change waits until the correct approver decides.
- A security or legal objection stops the change regardless of who approved it. The owner resolves the conflict and records the resolution.
- If the policy does not cover a situation, apply the principles in section 3 and escalate one tier up. Then propose an update to this document.

## 11. Review

This policy is a Draft until the buyer's product owner adopts it. After adoption:

- review it after the first 30 days of operation;
- review it quarterly, and after any incident that exposed a missing or unclear decision;
- record changes as a new version with a date and a short changelog entry;
- do not delete past versions from the decision log.
