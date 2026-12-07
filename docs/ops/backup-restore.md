# Backup and Restore — Workshop POS

| Field | Value |
|---|---|
| Status | Drill required at least once before production handover; repeat after major changes |
| Backup format | PostgreSQL custom-format dump (`pg_dump -Fc`) |
| Default retention | **7 daily + 4 weekly** ISO-week snapshots |
| RPO target | **≤ 24 hours** (daily 02:30 backup; worst case loses one day) |
| RTO target | **≤ 4 hours** (restore + verify + application smoke) |
| Backup permissions | Directory `0700`, file `0600` |
| Encryption | Optional `age`; Buyer-controlled key custody |
| Offsite | Not enabled by default; Buyer decision |
| Related | [Retention](retention.md), [incident response](incident-response.md), [personal data](../product/personal-data.md) |

> Backups contain personal data. Treat every dump as confidential, keep it on a Buyer-controlled
> volume, and do not copy production data into development, demos, screenshots, or tests.

## 1. Policy

- A custom-format dump runs daily from `scripts/backup.sh` (recommended host cron at 02:30
  `Asia/Jakarta`).
- Daily files are pruned only at the top level of `BACKUP_DIR` after `BACKUP_RETENTION_DAYS`
  (default 7). The `weekly/` directory is never touched by the daily prune.
- On Sunday (UTC ISO weekday 7), the successful daily file is copied once to
  `$BACKUP_DIR/weekly/workshop-pos-week-<G-W>.dump[.age]`. An existing same-week file is never
  overwritten.
- The newest `BACKUP_WEEKLY_RETENTION` weekly files (default 4) are kept by filename; older weekly
  files are pruned.
- A weekly copy or prune failure exits non-zero. The daily backup remains valid in `BACKUP_DIR`,
  but the script exits before printing its path; check the backup log and directory.
- No database URL, password, connection string, or file content is printed. The daily file path is
  printed on stdout for scripting; diagnostics go to stderr.
- Restore never targets the live database. `RESTORE_DATABASE_URL` is mandatory, must differ from
  `DATABASE_URL`, and must use a different database name even when the host differs.
- The scripts support stock macOS Bash 3.2: empty age/network argument arrays are guarded, so an
  encrypted restore without `BACKUP_AGE_IDENTITY` uses the host's default age identity and cannot
  silently succeed without running `age`/`pg_restore`.

## 2. Prerequisites

| Host path | Requirement |
|---|---|
| Docker path (primary) | Docker Engine + Compose; `postgres:17-alpine` image available; Compose network reachable |
| Local path | PostgreSQL 17 client tools (`pg_dump`, `pg_restore`) matching the server major |
| Encryption | `age` on the host that creates or restores encrypted backups |
| Storage | A Buyer-controlled volume with enough free space for 7 daily + 4 weekly dumps |
| Permissions | The invoking user owns the backup directory; `umask 077` |

`scripts/backup.sh` and `scripts/restore.sh` prefer a local `pg_dump`/`pg_restore`. If absent, they
fall back to `postgres:17-alpine` in Docker. The Docker backup runs as the invoking host UID/GID so
files stay host-owned; the Docker restore mounts the dump read-only.

## 3. Create a backup

### Compose network path (primary)

```bash
cd <deployment-directory>
export COMPOSE_PROJECT_NAME=workshop-pos
export DATABASE_URL='postgres://workshop_pos:<password>@db:5432/workshop_pos'
export BACKUP_DIR=/var/backups/workshop-pos
export BACKUP_RETENTION_DAYS=7
export BACKUP_WEEKLY_RETENTION=4

umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
BACKUP_FILE="$(scripts/backup.sh)"
stat -c '%a %n' "$BACKUP_DIR" "$BACKUP_FILE"   # Linux: 700 and 600
# macOS: stat -f '%Lp %n' "$BACKUP_DIR" "$BACKUP_FILE"
```

`DATABASE_URL` is read from the environment first, then from `.env`; an explicitly exported value
wins. The script never prints the URL. The Docker path uses the Compose network derived from
`COMPOSE_PROJECT_NAME` (`<project>_default`) for a `@db:` URL, and
`host.docker.internal:host-gateway` for `localhost`/`127.0.0.1`.

### Local client path

```bash
export DATABASE_URL='postgres://workshop_pos:<password>@127.0.0.1:5432/workshop_pos'
export BACKUP_DIR=/var/backups/workshop-pos
BACKUP_FILE="$(scripts/backup.sh)"
```

Use PostgreSQL 17 client tools with a PostgreSQL 17 server. A major mismatch is a failure, not a
fallback.

### Encrypted backups

```bash
export BACKUP_AGE_RECIPIENT='age1...'   # public key; safe to keep in the host environment
BACKUP_FILE="$(scripts/backup.sh)"
```

The plaintext dump is removed after `age -r` succeeds; the `.age` file is `0600`. The private
identity is **not** stored in this repository. Lose the key and the backups are unrecoverable. Keep
the identity offline, in the Buyer's key custody (password manager, HSM, or sealed offline media).

### Schedule (host cron)

```cron
30 2 * * * cd <deployment-directory> && ./scripts/backup.sh >> /var/log/workshop-pos-backup.log 2>&1
0 3 * * * cd <deployment-directory> && docker compose --profile tools run --rm -T tools npm run retention:report >> /var/log/workshop-pos-retention.log 2>&1
```

Keep the backup log `0600` and rotate it. The retention report is read-only and never deletes.

## 4. Restore into a disposable target

```bash
export RESTORE_DATABASE_URL='postgres://restore_user:<password>@127.0.0.1:<port>/restore'
export DATABASE_URL='postgres://workshop_pos:<password>@db:5432/workshop_pos'  # source, for the guard
export BACKUP_AGE_IDENTITY=/secure/path/age-identity.txt   # only for .age backups
scripts/restore.sh "$BACKUP_FILE" --yes
```

The script enforces:

- `RESTORE_DATABASE_URL` is present and `--yes` is present.
- The target URL is not byte-identical to `DATABASE_URL`.
- The target database name is not the source database name, even if hosts differ.
- Progress output is redacted to the target database name; credentials and hosts are not printed.
- `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error`; a partial restore
  cannot look successful.
- Encrypted dumps are decrypted to a `0600` temporary file removed by `trap`; `BACKUP_AGE_IDENTITY`
  is passed as `age -d -i`, otherwise the host's default age identity is used.
- The target database is never dropped; `--clean` drops/restores objects inside the named target
  only.

For a Compose-network target, set `COMPOSE_PROJECT_NAME` so the script can attach to
`<project>_default`. For a host target, the local client path is used. Create a fresh empty database
first; do not reuse a database that contains unrelated data.

Wait for the target database to be genuinely ready before restoring. `pg_isready` can succeed while
the official PostgreSQL image is still running its temporary init server; prefer a real query:

```bash
until docker exec <target-container> psql -U <user> -d <database> -c 'select 1' >/dev/null 2>&1; do
  sleep 1
done
```

## 5. Verification SQL and invariants

Run the same fingerprint against source and restore, then `diff`:

```sql
SELECT 'service_transactions', count(*), coalesce(sum(total),0)::text FROM service_transactions
UNION ALL SELECT 'service_transaction_items', count(*), coalesce(sum(line_total),0)::text FROM service_transaction_items
UNION ALL SELECT 'payments', count(*), coalesce(sum(amount),0)::text FROM payments
UNION ALL SELECT 'purchase_orders', count(*), coalesce(sum(total),0)::text FROM purchase_orders
UNION ALL SELECT 'goods_receipts', count(*), '0' FROM goods_receipts
UNION ALL SELECT 'supplier_invoices', count(*), coalesce(sum(total),0)::text FROM supplier_invoices
UNION ALL SELECT 'supplier_payments', count(*), coalesce(sum(amount),0)::text FROM supplier_payments
UNION ALL SELECT 'stock_movements', count(*), coalesce(sum(quantity_delta),0)::text FROM stock_movements
UNION ALL SELECT 'inventory_stock', count(*), coalesce(sum(quantity_on_hand),0)::text FROM inventory_stock
UNION ALL SELECT 'audit_events', count(*), '0' FROM audit_events
UNION ALL SELECT 'drizzle_migrations', count(*), '0' FROM drizzle.__drizzle_migrations
ORDER BY 1;
```

Every invariant query must return `0` on both databases:

```sql
-- Duplicate invoice numbers per outlet
SELECT count(*) FROM (
  SELECT outlet_id, invoice_number FROM service_transactions
  GROUP BY 1,2 HAVING count(*) > 1
) x;

-- Payments exceed the transaction total (voided payments excluded)
SELECT count(*) FROM service_transactions t
WHERE (SELECT coalesce(sum(amount),0) FROM payments p
       WHERE p.transaction_id = t.id AND p.voided_at IS NULL) > t.total;

-- Stock ledger equals on-hand
SELECT count(*) FROM (
  SELECT s.outlet_id, s.part_id, s.quantity_on_hand
  FROM inventory_stock s
  LEFT JOIN stock_movements m ON m.outlet_id = s.outlet_id AND m.part_id = s.part_id
  GROUP BY 1,2,3
  HAVING s.quantity_on_hand <> coalesce(sum(m.quantity_delta),0)
) x;

-- Void shape
SELECT count(*) FROM service_transactions WHERE status = 'void' AND voided_at IS NULL;

-- Payment void actor
SELECT count(*) FROM payments WHERE voided_at IS NOT NULL AND voided_by IS NULL;
```

Then smoke the restored application: `/api/health` returns 200, Owner sign-in succeeds, and
`/api/v1/me` plus `/api/v1/outlets` return the expected synthetic data. Stop the temporary server
after the check.

## 6. Drill result

> Replace this section with the observed result after each drill. Do not claim a drill that was not
> run after the final script edit.

| Field | Value |
|---|---|
| Drill timestamp | 2026-12-07, 12:44:49–12:44:58 UTC |
| Environment | Disposable Compose project `wp7-drill`, project-local network, fresh disposable restore database `finalrestore` |
| Source data | Synthetic demo seed: 23 service transactions, 29 items, 18 payments, 6 POs, 4 receipts, 18 supplier invoices, 2 supplier payments, 44 stock movements, 8 stock rows, 22 audit events, 2 migrations |
| Backup command | `scripts/backup.sh` (Docker `postgres:17-alpine` fallback; host UID/GID) |
| Backup size | 96,444 bytes |
| Backup duration | 2 s |
| Backup permissions | Directory `700`, file `600` |
| Restore command | `scripts/restore.sh "$BACKUP_FILE" --yes` into a fresh disposable database |
| Restore duration | 1 s |
| Total drill | 9 s from backup start through application smoke (target ≤ 1800 s) |
| Fingerprint diff | Empty diff; 11 rows identical between source and restore |
| Invariants | All five queries returned `0` on both databases (duplicate invoice, overpayment, stock ledger, void shape, payment-void actor) |
| Application smoke | `/api/health` 200; Owner sign-in 200; `/api/v1/me` and `/api/v1/outlets` 200 with 2 synthetic outlets |
| Local client path | PostgreSQL 17.7 `pg_dump`/`pg_restore`; backup 1 s (118,494 bytes), restore 1 s; fingerprint identical; invariants `0` |
| Encryption wiring | `age` command path exercised with a deterministic test double (daily and weekly `.dump.age`, `0600`, `age -d -i`, temp `0600` removed); real age ciphertext/key custody remains unexercised because `age` is not installed on the drill host |
| Weekly retention | Sunday path simulated with a `date` test double: newest 4 weekly files kept, older pruned, existing same-week file not overwritten; directory `700`, files `600` |
| RPO / RTO evidence | RPO ≤ 24 h by the daily 02:30 schedule; measured restore 1 s and full backup→restore→smoke 9 s, far below the 4 h RTO target |

## 7. Failure modes

| Failure | Detection | Action |
|---|---|---|
| Docker/daemon unavailable | `docker network inspect` / `docker run` fails | Start Docker or use local `pg_dump`; do not silently skip |
| Compose network name mismatch | `docker network inspect <project>_default` fails | Set `COMPOSE_PROJECT_NAME`; list networks |
| Backup directory not writable or disk full | `pg_dump`/`chmod` non-zero, `-s` check | Fix permissions/space; never delete live data |
| `pg_dump`/`pg_restore` major mismatch | server/client error | Use `postgres:17-alpine` or matching PostgreSQL 17 tools |
| Password contains URL metacharacters | authentication failure | URL-encode; quote `.env`; never echo the URL |
| Target equals live DB | restore guard | Refuse; choose a distinct database name |
| `pg_restore --exit-on-error` fails | non-zero | Drop/recreate the disposable target; never retry into live |
| age key missing or wrong | `age -d` fails | Restore only with the matching identity; key custody is the Buyer's |
| Restore leaves partial objects | `--clean --if-exists` on a fresh DB | Recreate the disposable database and verify counts |
| Weekly copy fails | non-zero exit after a valid daily dump | Fix the weekly directory/permissions; the daily file is still valid |
| Weekly prune fails | non-zero exit | Fix permissions; inspect `$BACKUP_DIR/weekly` manually |

## 8. Cleanup after a drill

Only for a disposable project:

```bash
docker rm -f <disposable-restore-container> >/dev/null 2>&1 || true
docker compose -p <disposable-project> down -v --remove-orphans
rm -rf <disposable-backup-dir> <temporary verification files>
```

Never run `down -v` against a stack that holds real data.

## 9. Buyer actions

- Choose the backup volume and free-space/retention alerting.
- Decide whether to enable `age` encryption; create and custody the identity offline.
- Decide whether to add an offsite backup processor; if yes, record it in
  [personal data](../product/personal-data.md) and use encrypted backups only.
- Confirm the retention periods legally before authorising any deletion/anonymisation.
- Run and record a restore drill on the Buyer's own infrastructure before go-live.
- Keep the completed drill result and any private contact/key details in the Buyer's private
  operations vault, never in this repository.
