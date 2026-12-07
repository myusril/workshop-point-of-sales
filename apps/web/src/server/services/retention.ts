import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { Client, type ClientConfig } from "pg";

export const RETENTION_POLICY_VERSION = "personal-data-2026-12-06";
export const RETENTION_APPLICATION_NAME = "workshop-pos-retention-report";
const QUERY_TIMEOUT_MS = 300_000;

export type RetentionWarning = "backup_dir_missing" | "weekly_dir_missing";

export type RetentionCutoffs = {
  financial: string;
  customerContact: string;
  vehicle: string;
  staff: string;
  audit: string;
  import: string;
};

export type RetentionFinancialCounts = {
  serviceTransactions: number;
  serviceTransactionItems: number;
  payments: number;
  purchaseOrders: number;
  goodsReceipts: number;
  supplierInvoices: number;
  supplierPayments: number;
  stockMovements: number;
};

export type RetentionBackupCounts = {
  daily: number;
  weekly: number;
  oldest: string | null;
  newest: string | null;
};

export type RetentionCounts = {
  financial: RetentionFinancialCounts;
  customerContact: number;
  vehicleIdentifiers: number;
  staffAccounts: number;
  mechanics: number;
  auditEvents: number;
  importSummaries: number;
  backups: RetentionBackupCounts;
};

export type RetentionReport = {
  report: "retention";
  mode: "report-only";
  policyVersion: string;
  asOf: string;
  cutoffs: RetentionCutoffs;
  counts: RetentionCounts;
  warnings: RetentionWarning[];
};

export type RetentionReportOptions = {
  connectionString: string;
  asOf?: Date;
  /** Base backup directory. Never created or read beyond directory metadata. */
  backupDir?: string;
};

const DAILY_BACKUP_PATTERN = /^workshop-pos-\d{8}T\d{6}Z\.dump(?:\.age)?$/;
const WEEKLY_BACKUP_PATTERN = /^workshop-pos-week-\d{4}-W\d{2}\.dump(?:\.age)?$/;

/**
 * A dedicated client for the retention report. The startup option plus the
 * explicit read-only transaction make every write fail with SQLSTATE 25006.
 */
export function createRetentionClient(connectionString: string): Client {
  const config: ClientConfig = {
    connectionString,
    application_name: RETENTION_APPLICATION_NAME,
    options: "-c default_transaction_read_only=on -c timezone=UTC",
    statement_timeout: QUERY_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  };
  return new Client(config);
}

type CutoffRow = {
  financial: Date;
  customerContact: Date;
  vehicle: Date;
  staff: Date;
  audit: Date;
  import: Date;
};

type FinancialCountRow = {
  serviceTransactions: number;
  serviceTransactionItems: number;
  payments: number;
  purchaseOrders: number;
  goodsReceipts: number;
  supplierInvoices: number;
  supplierPayments: number;
  stockMovements: number;
};

type CountRow = { count: number };

const CUTOFF_QUERY = `
  SELECT
    ($1::timestamptz - interval '10 years') AS "financial",
    ($1::timestamptz - interval '5 years') AS "customerContact",
    ($1::timestamptz - interval '10 years') AS "vehicle",
    ($1::timestamptz - interval '2 years') AS "staff",
    ($1::timestamptz - interval '2 years') AS "audit",
    ($1::timestamptz - interval '90 days') AS "import"
`;

const FINANCIAL_COUNT_QUERY = `
  SELECT
    (SELECT count(*)::int FROM service_transactions
       WHERE created_at < $1::timestamptz - interval '10 years') AS "serviceTransactions",
    (SELECT count(*)::int FROM service_transaction_items i
       JOIN service_transactions t ON t.id = i.transaction_id
       WHERE t.created_at < $1::timestamptz - interval '10 years') AS "serviceTransactionItems",
    (SELECT count(*)::int FROM payments
       WHERE paid_at < $1::timestamptz - interval '10 years') AS "payments",
    (SELECT count(*)::int FROM purchase_orders
       WHERE order_date < $1::timestamptz - interval '10 years') AS "purchaseOrders",
    (SELECT count(*)::int FROM goods_receipts
       WHERE received_at < $1::timestamptz - interval '10 years') AS "goodsReceipts",
    (SELECT count(*)::int FROM supplier_invoices
       WHERE issued_at < $1::timestamptz - interval '10 years') AS "supplierInvoices",
    (SELECT count(*)::int FROM supplier_payments
       WHERE paid_at < $1::timestamptz - interval '10 years') AS "supplierPayments",
    (SELECT count(*)::int FROM stock_movements
       WHERE created_at < $1::timestamptz - interval '10 years') AS "stockMovements"
`;

const CUSTOMER_CONTACT_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM customers c
  WHERE c.anonymized_at IS NULL
    AND c.created_at < $1::timestamptz - interval '5 years'
    AND NOT EXISTS (
      SELECT 1 FROM service_transactions t
      WHERE t.customer_id = c.id
        AND t.created_at >= $1::timestamptz - interval '5 years'
    )
`;

const VEHICLE_IDENTIFIER_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM vehicles v
  WHERE v.created_at < $1::timestamptz - interval '10 years'
    AND NOT EXISTS (
      SELECT 1 FROM service_transactions t
      WHERE t.vehicle_id = v.id
        AND t.created_at >= $1::timestamptz - interval '10 years'
    )
`;

const STAFF_ACCOUNT_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM users u
  WHERE u.is_owner = false
    AND u.created_at < $1::timestamptz - interval '2 years'
    AND u.updated_at < $1::timestamptz - interval '2 years'
    AND NOT EXISTS (SELECT 1 FROM outlet_memberships m WHERE m.user_id = u.id)
    AND NOT EXISTS (
      SELECT 1 FROM sessions s
      WHERE s.user_id = u.id AND s.updated_at >= $1::timestamptz - interval '2 years'
    )
`;

const MECHANIC_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM mechanics
  WHERE is_active = false
    AND updated_at < $1::timestamptz - interval '2 years'
`;

const IMPORT_SUMMARY_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM import_jobs
  WHERE created_at < $1::timestamptz - interval '90 days'
`;

const AUDIT_EVENT_COUNT_QUERY = `
  SELECT count(*)::int AS "count"
  FROM audit_events ae
  WHERE ae.created_at < $1::timestamptz - interval '2 years'
    AND NOT (
      (ae.entity_type = 'service_transaction' AND EXISTS (
         SELECT 1 FROM service_transactions x
         WHERE x.id = ae.entity_id AND x.created_at >= $1::timestamptz - interval '10 years'))
      OR (ae.entity_type = 'payment' AND EXISTS (
         SELECT 1 FROM payments x
         WHERE x.id = ae.entity_id AND x.paid_at >= $1::timestamptz - interval '10 years'))
      OR (ae.entity_type = 'purchase_order' AND EXISTS (
         SELECT 1 FROM purchase_orders x
         WHERE x.id = ae.entity_id AND x.order_date >= $1::timestamptz - interval '10 years'))
      OR (ae.entity_type = 'goods_receipt' AND EXISTS (
         SELECT 1 FROM goods_receipts x
         WHERE x.id = ae.entity_id AND x.received_at >= $1::timestamptz - interval '10 years'))
      OR (ae.entity_type = 'supplier_invoice' AND EXISTS (
         SELECT 1 FROM supplier_invoices x
         WHERE x.id = ae.entity_id AND x.issued_at >= $1::timestamptz - interval '10 years'))
      OR (ae.entity_type = 'supplier_payment' AND EXISTS (
         SELECT 1 FROM supplier_payments x
         WHERE x.id = ae.entity_id AND x.paid_at >= $1::timestamptz - interval '10 years'))
    )
`;

function isEnoent(error: unknown): error is { code: "ENOENT" } {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

async function isRealDirectory(path: string): Promise<boolean> {
  try {
    const stats = await lstat(path);
    return stats.isDirectory();
  } catch (error) {
    if (isEnoent(error)) return false;
    throw error;
  }
}

type BackupFile = { mtimeMs: number };

async function listBackupFiles(dir: string, pattern: RegExp): Promise<BackupFile[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: BackupFile[] = [];
  for (const entry of entries) {
    if (!pattern.test(entry.name)) continue;
    try {
      const stats = await lstat(join(dir, entry.name));
      if (!stats.isFile()) continue;
      files.push({ mtimeMs: stats.mtimeMs });
    } catch (error) {
      if (isEnoent(error)) continue;
      throw error;
    }
  }
  return files;
}

export type BackupCountResult = {
  counts: RetentionBackupCounts;
  warnings: RetentionWarning[];
};

/** Count backup files from directory metadata only; never follows symlinks or reads bytes. */
export async function countBackups(backupDir: string): Promise<BackupCountResult> {
  if (!(await isRealDirectory(backupDir))) {
    return {
      counts: { daily: 0, weekly: 0, oldest: null, newest: null },
      warnings: ["backup_dir_missing"],
    };
  }

  const warnings: RetentionWarning[] = [];
  const daily = await listBackupFiles(backupDir, DAILY_BACKUP_PATTERN);

  const weeklyDir = join(backupDir, "weekly");
  let weekly: BackupFile[] = [];
  if (await isRealDirectory(weeklyDir)) {
    weekly = await listBackupFiles(weeklyDir, WEEKLY_BACKUP_PATTERN);
  } else {
    warnings.push("weekly_dir_missing");
  }

  const all = [...daily, ...weekly];
  let oldestMs: number | null = null;
  let newestMs: number | null = null;
  for (const file of all) {
    if (oldestMs === null || file.mtimeMs < oldestMs) oldestMs = file.mtimeMs;
    if (newestMs === null || file.mtimeMs > newestMs) newestMs = file.mtimeMs;
  }

  return {
    counts: {
      daily: daily.length,
      weekly: weekly.length,
      oldest: oldestMs === null ? null : new Date(oldestMs).toISOString(),
      newest: newestMs === null ? null : new Date(newestMs).toISOString(),
    },
    warnings,
  };
}

/**
 * Produce the report-only retention counts. Uses a dedicated read-only client
 * and SELECT statements only; it never calls write repositories or mutates data.
 */
export async function runRetentionReport(
  options: RetentionReportOptions,
): Promise<RetentionReport> {
  const asOf = options.asOf ?? new Date();
  if (!(asOf instanceof Date) || Number.isNaN(asOf.getTime())) {
    throw new Error("Invalid as-of instant");
  }
  const backupDir = options.backupDir ?? "backups";

  const client = createRetentionClient(options.connectionString);
  await client.connect();
  try {
    await client.query("BEGIN TRANSACTION READ ONLY");
    await client.query("SET LOCAL statement_timeout = '300s'");
    await client.query("SET LOCAL lock_timeout = '5s'");

    const cutoffResult = await client.query<CutoffRow>(CUTOFF_QUERY, [asOf]);
    const cutoffRow = cutoffResult.rows[0];
    if (!cutoffRow) throw new Error("Cutoff query returned no rows");

    const financialResult = await client.query<FinancialCountRow>(FINANCIAL_COUNT_QUERY, [asOf]);
    const financial = financialResult.rows[0];
    if (!financial) throw new Error("Financial count query returned no rows");

    const customerContact = await client.query<CountRow>(CUSTOMER_CONTACT_COUNT_QUERY, [asOf]);
    const vehicle = await client.query<CountRow>(VEHICLE_IDENTIFIER_COUNT_QUERY, [asOf]);
    const staff = await client.query<CountRow>(STAFF_ACCOUNT_COUNT_QUERY, [asOf]);
    const mechanisms = await client.query<CountRow>(MECHANIC_COUNT_QUERY, [asOf]);
    const audit = await client.query<CountRow>(AUDIT_EVENT_COUNT_QUERY, [asOf]);
    const imports = await client.query<CountRow>(IMPORT_SUMMARY_COUNT_QUERY, [asOf]);

    const backups = await countBackups(backupDir);

    await client.query("COMMIT");

    const countOf = (result: { rows: CountRow[] }): number => result.rows[0]?.count ?? 0;

    return {
      report: "retention",
      mode: "report-only",
      policyVersion: RETENTION_POLICY_VERSION,
      asOf: asOf.toISOString(),
      cutoffs: {
        financial: cutoffRow.financial.toISOString(),
        customerContact: cutoffRow.customerContact.toISOString(),
        vehicle: cutoffRow.vehicle.toISOString(),
        staff: cutoffRow.staff.toISOString(),
        audit: cutoffRow.audit.toISOString(),
        import: cutoffRow.import.toISOString(),
      },
      counts: {
        financial: {
          serviceTransactions: financial.serviceTransactions,
          serviceTransactionItems: financial.serviceTransactionItems,
          payments: financial.payments,
          purchaseOrders: financial.purchaseOrders,
          goodsReceipts: financial.goodsReceipts,
          supplierInvoices: financial.supplierInvoices,
          supplierPayments: financial.supplierPayments,
          stockMovements: financial.stockMovements,
        },
        customerContact: countOf(customerContact),
        vehicleIdentifiers: countOf(vehicle),
        staffAccounts: countOf(staff),
        mechanics: countOf(mechanisms),
        auditEvents: countOf(audit),
        importSummaries: countOf(imports),
        backups: backups.counts,
      },
      warnings: backups.warnings,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction may already be closed; the original error is authoritative.
    }
    throw error;
  } finally {
    await client.end();
  }
}

export function formatRetentionReportText(report: RetentionReport): string {
  const financial = report.counts.financial;
  return [
    `retention ${report.mode}`,
    `asOf=${report.asOf}`,
    `financial.serviceTransactions=${financial.serviceTransactions}`,
    `financial.serviceTransactionItems=${financial.serviceTransactionItems}`,
    `financial.payments=${financial.payments}`,
    `financial.purchaseOrders=${financial.purchaseOrders}`,
    `financial.goodsReceipts=${financial.goodsReceipts}`,
    `financial.supplierInvoices=${financial.supplierInvoices}`,
    `financial.supplierPayments=${financial.supplierPayments}`,
    `financial.stockMovements=${financial.stockMovements}`,
    `customerContact=${report.counts.customerContact}`,
    `vehicleIdentifiers=${report.counts.vehicleIdentifiers}`,
    `staffAccounts=${report.counts.staffAccounts}`,
    `mechanics=${report.counts.mechanics}`,
    `auditEvents=${report.counts.auditEvents}`,
    `importSummaries=${report.counts.importSummaries}`,
    `backups.daily=${report.counts.backups.daily}`,
    `backups.weekly=${report.counts.backups.weekly}`,
    `backups.oldest=${report.counts.backups.oldest ?? "null"}`,
    `backups.newest=${report.counts.backups.newest ?? "null"}`,
  ].join(" ");
}
