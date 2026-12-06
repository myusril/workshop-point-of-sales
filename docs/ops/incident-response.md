# Incident Response Runbook — Workshop POS

| Field | Value |
|---|---|
| Scope | Security incident or personal-data breach in a Buyer-hosted Workshop POS deployment |
| Controller | **Buyer**, from handover onward |
| Engineering role | Contain, preserve evidence, scope affected data, assist notification |
| Legal clock | UU PDP: 3 × 24 hours for notification, as applicable |
| Related | [personal-data.md](../product/personal-data.md), [STATUS.md](../STATUS.md) |

> This is an engineering runbook, not legal advice. The Buyer, as Data Controller, decides whether and how to notify the authority and affected data subjects, with legal counsel.

## 1. Roles

| Role | Responsibility |
|---|---|
| Buyer / Controller | Owns the incident decision, legal assessment, and notifications |
| Incident Lead | Engineering lead; coordinates containment and evidence |
| Ops / Hosting | VPS, Docker, network, TLS, backups, access revocation |
| Privacy/Legal | Buyer's counsel; notification content and timing |
| Comms | Single spokesperson; no speculative public statements |

Before handover, the Founder/seller acts as Incident Lead for synthetic demo data only.

## 2. Severity

| Severity | Examples | Target response |
|---|---|---|
| SEV-1 | Confirmed personal-data breach, database exfiltration, admin account compromise, ransomware | Immediate; notify Buyer within 1 hour |
| SEV-2 | Suspected breach, cross-outlet data exposure, lost device with active session, backup leak | Within 4 hours |
| SEV-3 | Failed login spike, vulnerable dependency, misconfiguration without evidence of access | Within 1 business day |
| SEV-4 | Minor operational issue, no personal data | Normal support |

## 3. Detection sources

- `/api/health` failure or container restart loop.
- Pino error logs and audit anomalies (mass void, mass export, repeated `404` cross-outlet probes).
- Backup failure or unexpected backup access.
- User report of wrong-outlet data, missing invoice, or unauthorized change.
- Hosting provider alert, TLS certificate issue, or unexpected login.
- Dependency/vulnerability advisory affecting a shipped package.

## 4. First 60 minutes

1. **Declare** severity and Incident Lead; open a private incident channel.
2. **Contain, do not destroy:**
   - Revoke compromised sessions/users; rotate `BETTER_AUTH_SECRET` if session integrity is in doubt.
   - If the host is compromised, isolate the VPS at the network level; do not wipe it.
   - Stop outbound traffic only if exfiltration is suspected; preserve logs first.
3. **Preserve evidence:**
   - Snapshot the database volume and relevant container logs.
   - Export `audit_events` for the suspected window.
   - Record timestamps, actors, commands, and chain of custody.
   - Do not delete rows, logs, or backups.
4. **Assess scope:** which outlets, data categories, subjects, and time window; whether data left the Buyer's infrastructure.
5. **Notify** the Buyer/Controller according to severity. The Buyer decides the 3 × 24-hour notification.
6. **Record** decisions and actions in a timeline; avoid PII in the incident channel.

## 5. Evidence preservation

- Database: `pg_dump -Fc` to an access-restricted location; hash the file (`sha256sum`).
- Logs: copy the relevant time window; do not edit.
- Audit: export events with actor, outlet, action, entity, timestamp; metadata only.
- Host: preserve auth logs, container inspect output, and network flow logs if available.
- Chain of custody: who collected what, when, where, and hash.

## 6. Notification (Buyer decision)

UU PDP requires notification to the authority and affected data subjects within **3 × 24 hours** where applicable. The Buyer's counsel determines applicability and content. A notification should cover:

- What happened and when.
- Data categories and approximate number of subjects.
- Likely consequences.
- Measures taken and measures the subject should take.
- Contact point for questions.
- Whether cross-border transfer occurred (default: no).

Do not notify subjects before the Buyer/legal approves the content, unless a delay would increase harm and the Buyer directs otherwise.

## 7. Recovery

1. Patch the root cause; rotate all secrets and credentials exposed or suspected.
2. Restore from a known-good backup only after preserving evidence.
3. Re-enable access with least privilege; force password resets where appropriate.
4. Verify invoice/stock/payment integrity with reconciliation queries.
5. Monitor for recurrence for at least 30 days.
6. Confirm with the Buyer that normal operation may resume.

## 8. Post-incident

- Root-cause analysis within 7 days.
- Corrective actions with owners and dates.
- Update `docs/product/personal-data.md` if data categories, recipients, or retention changed.
- Update this runbook and add a regression test or control.
- Record whether notification was required and when it was sent.
- Preserve the incident record per the Buyer's retention policy.

## 9. Contacts (fill in the private handover pack)

| Role | Contact |
|---|---|
| Buyer Controller | _Buyer to complete_ |
| Buyer Legal/Privacy | _Buyer to complete_ |
| Incident Lead (engineering) | _Buyer/ops to complete_ |
| Hosting provider | _Buyer to complete_ |
| DPO (if appointed) | _Buyer to complete_ |

Never commit personal phone numbers, emails, or credentials to this repository. Keep the completed contact sheet in the Buyer's private operations vault.

## 10. Prohibited actions

- Do not delete logs, database rows, or backups during an investigation.
- Do not send raw personal data, passwords, tokens, or database dumps in chat or email.
- Do not make public statements without Buyer/legal approval.
- Do not restore over the compromised environment before evidence is preserved.
- Do not use production personal data in tests or demo environments.
