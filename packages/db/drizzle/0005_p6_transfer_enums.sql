-- 0005_p6_transfer_enums
--
-- P6 of ADR-0002 §5: add the two stock-ledger entry types and the source type
-- used by a manual inter-outlet transfer (BR-013).
--
-- Safe enum strategy. The drizzle migrator wraps every pending migration in a
-- single transaction, so splitting files alone does not create two commits.
-- PostgreSQL 12+ allows ADD VALUE inside a transaction but rejects using a new
-- label as an enum literal before that transaction commits. This migration
-- therefore adds labels only; the next migration installs its checks with
-- `::text` comparisons so no new label is ever cast to the enum in the same
-- transaction. A fresh database applies 0005 and 0006 atomically.
--
-- `IF NOT EXISTS` keeps the statement idempotent if an operator has already
-- added a label by hand; it never removes or reorders existing values.
--
-- Down path: PostgreSQL has no `ALTER TYPE ... DROP VALUE`. Restore the
-- pre-migration backup, or recreate both enum types without the P6 labels
-- after removing every transfer ledger row and the stock_transfers table.

ALTER TYPE "public"."ledger_entry_type" ADD VALUE IF NOT EXISTS 'TRANSFER_OUT';--> statement-breakpoint
ALTER TYPE "public"."ledger_entry_type" ADD VALUE IF NOT EXISTS 'TRANSFER_IN';--> statement-breakpoint
ALTER TYPE "public"."ledger_source_type" ADD VALUE IF NOT EXISTS 'TRANSFER';
