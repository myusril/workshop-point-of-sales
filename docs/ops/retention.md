# Retention Report — Workshop POS

| Field | Value |
|---|---|
| Status | **Report-only.** Deletion and anonymisation are disabled pending Buyer legal confirmation |
| Policy version | `personal-data-2026-12-06` |
| Command | `npm run retention:report` |
| Schedule | Host cron or systemd timer; no new service |
| Privacy inventory | [docs/product/personal-data.md](../product/personal-data.md) §3 |

> This is an engineering report, not a legal retention decision. The Buyer, as Data Controller, confirms the periods and authorises any future deletion or anonymisation.

## 1. What the job does

`npm run retention:report` opens a dedicated PostgreSQL connection with
`default_transaction_read_only=on`, starts an explicit `BEGIN TRANSACTION READ ONLY`, and runs
`SELECT` statements only. It never inserts, updates, deletes, anonymises, or mutates invoices,
payments, stock movements, inventory stock, audit rows, or any other table.

It counts records older than the proposed cutoffs and counts backup files from directory metadata:

| Category | Basis | Cutoff |
|---|---|---|
| Financial records | `service_transactions`, items, `payments`, `purchase_orders`, `goods_receipts`, `supplier_invoices`, `supplier_payments`, `stock_movements` | 10 years |
| Customer contact | No transaction in the last 5 years and not already anonymised | 5 years since creation |
| Vehicle identifiers | No transaction in the last 10 years | 10 years since creation |
| Staff accounts | Non-owner, no outlet membership, no session refresh | 2 years |
| Mechanic master | Inactive and untouched | 2 years since `updated_at` |
| Audit events | Not linked to a retained financial record | 2 years |
| Import summaries | `import_jobs`; raw files are never persisted | 90 days |
| Backups | Daily files and `weekly/` ISO-week files | Count only |

The job is idempotent and safe to run repeatedly. It prints counts only; it never prints a
connection string, host, backup path, filename, row value, ID, name, phone, email, address, plate,
VIN, invoice number, or audit metadata.

**Known schema limits.** The report is an indicator, not a legal determination:

- `users` has no `is_active`/`deactivated_at`; inactive staff is a proxy (non-owner, no membership, no session refresh in 2 years).
- `mechanics.updated_at` is the last master-data change, not the deactivation instant.
- `audit_events` links to financial records through `entity_type`/`entity_id`; custom entity types may not be recognised.

## 2. Command and configuration

```bash
# JSON on stdout (default). --silent suppresses npm's script banner so the
# output is one parseable JSON object.
npm run --silent retention:report

# Reproducible reference instant and a text table
npm run --silent retention:report -- --as-of 2026-12-07T00:00:00Z --backup-dir /var/backups/workshop-pos --text

# Inside Compose (the tools profile mounts the host backup directory read-only)
docker compose --profile tools run --rm -T tools npm run --silent retention:report
```

| Variable / flag | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | — | Report connection; never printed |
| `RETENTION_AS_OF` / `--as-of` | no | current instant | ISO-8601; fixes all cutoffs |
| `RETENTION_BACKUP_DIR` / `--backup-dir` | no | `BACKUP_DIR`, then `./backups` | Missing directory is a warning, never created |
| `--text` | no | JSON | Human-readable counts |

Exit codes:

| Code | Meaning |
|---|---|
| `0` | Report completed, even when counts are non-zero |
| `1` | Connection, query, or configuration failure |
| `2` | Usage error |

## 3. Output

JSON fields:

```text
report, mode, policyVersion, asOf, cutoffs{...}, counts{financial{...}, customerContact,
vehicleIdentifiers, staffAccounts, mechanics, auditEvents, importSummaries,
backups{daily, weekly, oldest, newest}}, warnings[]
```

Text mode prints the same counts as one line, including `backups.oldest` and `backups.newest`.
`npm run retention:report` without `--silent` still prints the JSON/text, but npm prefixes its script
banner; use `npm run --silent` or call the CLI directly when another tool parses stdout.

Warnings are non-fatal:

| Warning | Meaning | Action |
|---|---|---|
| `backup_dir_missing` | The configured backup directory is absent or not a real directory | Check `BACKUP_DIR` / `RETENTION_BACKUP_DIR`; the job never creates it |
| `weekly_dir_missing` | The daily backup directory exists but `weekly/` does not | Expected until the first Sunday snapshot; verify the backup schedule |

## 4. Scheduling (host cron or systemd; no new service)

The job uses the existing Compose `tools` profile and the read-only `BACKUP_DIR` mount. It adds no
service, daemon, sidecar, telemetry, or processor.

### Cron (host)

Run daily after the backup window (the default backup is 02:30; report at 03:00):

```cron
0 3 * * * cd /opt/workshop-pos && docker compose --profile tools run --rm -T tools npm run retention:report >> /var/log/workshop-pos-retention.log 2>&1
```

Use the directory that contains the Buyer's `compose.yaml` and `.env`. Keep the log `0600` and
rotate it with the host's log policy. The JSON output contains counts only.

### systemd timer (host)

`/etc/systemd/system/workshop-pos-retention.service`:

```ini
[Unit]
Description=Workshop POS report-only retention count
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
WorkingDirectory=/opt/workshop-pos
ExecStart=/usr/bin/docker compose --profile tools run --rm -T tools npm run retention:report
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
```

`/etc/systemd/system/workshop-pos-retention.timer`:

```ini
[Unit]
Description=Daily Workshop POS retention report

[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now workshop-pos-retention.timer
journalctl -u workshop-pos-retention.service
```

### Compose wiring

The `tools` profile mounts the host backup directory read-only at `/backups` and sets
`RETENTION_BACKUP_DIR=/backups`. Set `BACKUP_DIR` in `.env` to the host backup directory; the same
value drives `scripts/backup.sh` and the Compose mount. `RETENTION_AS_OF` is passed through when set.

If the Buyer runs the CLI directly on a host with Node 24 and `DATABASE_URL`, no container is
needed; the read-only transaction is identical.

## 5. Operating procedure

1. Run the report after the nightly backup; keep the JSON/text output with the operations log.
2. Compare `backups.daily` to `BACKUP_RETENTION_DAYS` and `backups.weekly` to
   `BACKUP_WEEKLY_RETENTION`; investigate missing warnings.
3. Do **not** delete, anonymise, or rewrite rows based on this report. Deletion and anonymisation
   require a written Buyer/legal decision and a separate, reviewed change.
4. When the Buyer confirms the policy, record the decision in
   [docs/product/personal-data.md](../product/personal-data.md) and schedule a separate
   implementation work package; that work is outside WP7.

## 6. WP7 drill evidence

The report was run twice through the Compose `tools` profile against the synthetic demo database
with `--as-of 2026-12-07T00:00:00Z` and a backup directory containing one daily and one weekly file:

```text
retention report-only asOf=2026-12-07T00:00:00.000Z financial.serviceTransactions=0
financial.serviceTransactionItems=0 financial.payments=0 financial.purchaseOrders=0
financial.goodsReceipts=0 financial.supplierInvoices=0 financial.supplierPayments=0
financial.stockMovements=0 customerContact=0 vehicleIdentifiers=0 staffAccounts=0
mechanics=0 auditEvents=0 importSummaries=0 backups.daily=1 backups.weekly=1
```

The two runs were byte-identical (idempotent), `warnings` was empty, and no table changed. This is
evidence that the report is read-only, not authorisation to delete anything.

## 7. References

- [Personal data inventory](../product/personal-data.md)
- [Backup and restore](backup-restore.md)
- [Incident response](incident-response.md)
- [Handover pack](../handover.md)
