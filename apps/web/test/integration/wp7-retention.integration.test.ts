import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db";
import {
  auditEvents,
  customers,
  goodsReceipts,
  importJobs,
  inventoryStock,
  mechanics,
  outletMemberships,
  outlets,
  parts,
  payments,
  purchaseOrders,
  serviceTransactionItems,
  serviceTransactions,
  sessions,
  stockMovements,
  supplierInvoices,
  supplierPayments,
  suppliers,
  users,
  vehicles,
} from "@/server/db/schema";
import {
  createRetentionClient,
  formatRetentionReportText,
  type RetentionReport,
  runRetentionReport,
} from "@/server/services/retention";
import { resetDatabase } from "./wp2-fixtures";

const databaseUrl = process.env.DATABASE_URL ?? "";
if (!databaseUrl) throw new Error("DATABASE_URL is required for integration tests");

const AS_OF = new Date("2026-12-07T00:00:00.000Z");
const FINANCIAL_CUTOFF = new Date("2016-12-07T00:00:00.000Z");
const CUSTOMER_CUTOFF = new Date("2021-12-07T00:00:00.000Z");
const STAFF_CUTOFF = new Date("2024-12-07T00:00:00.000Z");
const IMPORT_CUTOFF = new Date("2026-09-08T00:00:00.000Z");
const RECENT = new Date("2026-11-01T00:00:00.000Z");

const oneSecondBefore = (instant: Date) => new Date(instant.getTime() - 1000);

type SeedIds = {
  oldTransactionId: string;
  recentTransactionId: string;
  recentPaymentId: string;
};

let seedIds: SeedIds;
let backupRoot: string;
let backupDir: string;
let emptyBackupDir: string;
let missingBackupDir: string;

function first<T>(rows: T[]): T {
  const row = rows[0];
  if (!row) throw new Error("Fixture insert returned no row");
  return row;
}

async function seedRetentionFixture(): Promise<SeedIds> {
  const db = getDb();
  const outlet = first(
    await db
      .insert(outlets)
      .values({ code: "RET-A", name: "Retention Outlet" })
      .returning({ id: outlets.id }),
  );
  const part = first(
    await db
      .insert(parts)
      .values({
        sku: "RET-PART-1",
        name: "Retention Part",
        costPrice: "10.00",
        sellingPrice: "20.00",
      })
      .returning({ id: parts.id }),
  );
  const supplier = first(
    await db
      .insert(suppliers)
      .values({ outletId: outlet.id, name: "Retention Supplier" })
      .returning({ id: suppliers.id }),
  );

  const owner = first(
    await db
      .insert(users)
      .values({
        name: "Retention Owner",
        email: "retention.owner@example.com",
        isOwner: true,
        createdAt: RECENT,
        updatedAt: RECENT,
      })
      .returning({ id: users.id }),
  );
  const staleStaff = first(
    await db
      .insert(users)
      .values({
        name: "Stale Staff",
        email: "stale.staff@example.com",
        createdAt: oneSecondBefore(STAFF_CUTOFF),
        updatedAt: oneSecondBefore(STAFF_CUTOFF),
      })
      .returning({ id: users.id }),
  );
  const sessionStaff = first(
    await db
      .insert(users)
      .values({
        name: "Session Staff",
        email: "session.staff@example.com",
        createdAt: oneSecondBefore(STAFF_CUTOFF),
        updatedAt: oneSecondBefore(STAFF_CUTOFF),
      })
      .returning({ id: users.id }),
  );
  const memberStaff = first(
    await db
      .insert(users)
      .values({
        name: "Member Staff",
        email: "member.staff@example.com",
        createdAt: oneSecondBefore(STAFF_CUTOFF),
        updatedAt: oneSecondBefore(STAFF_CUTOFF),
      })
      .returning({ id: users.id }),
  );
  await db.insert(users).values({
    name: "Boundary Staff",
    email: "boundary.staff@example.com",
    createdAt: STAFF_CUTOFF,
    updatedAt: STAFF_CUTOFF,
  });
  await db.insert(sessions).values({
    expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    token: "retention-session-token",
    userId: sessionStaff.id,
    createdAt: RECENT,
    updatedAt: RECENT,
  });
  await db.insert(outletMemberships).values({
    outletId: outlet.id,
    userId: memberStaff.id,
    role: "cashier",
  });
  expect(staleStaff.id).toBeTruthy();

  const countedCustomer = first(
    await db
      .insert(customers)
      .values({
        outletId: outlet.id,
        name: "Retention Customer A",
        phone: "0800-0000-0100",
        normalizedPhone: "080000000100",
        createdAt: oneSecondBefore(CUSTOMER_CUTOFF),
      })
      .returning({ id: customers.id }),
  );
  const suppressedCustomer = first(
    await db
      .insert(customers)
      .values({
        outletId: outlet.id,
        name: "Retention Customer B",
        phone: "0800-0000-0101",
        normalizedPhone: "080000000101",
        createdAt: oneSecondBefore(CUSTOMER_CUTOFF),
      })
      .returning({ id: customers.id }),
  );
  const boundaryCustomer = first(
    await db
      .insert(customers)
      .values({
        outletId: outlet.id,
        name: "Boundary Customer",
        phone: "0800-0000-0102",
        normalizedPhone: "080000000102",
        createdAt: CUSTOMER_CUTOFF,
      })
      .returning({ id: customers.id }),
  );
  const countedVehicle = first(
    await db
      .insert(vehicles)
      .values({
        outletId: outlet.id,
        customerId: countedCustomer.id,
        plateNumber: "B 9001 XY",
        normalizedPlate: "B9001XY",
        createdAt: oneSecondBefore(FINANCIAL_CUTOFF),
      })
      .returning({ id: vehicles.id }),
  );
  const suppressedVehicle = first(
    await db
      .insert(vehicles)
      .values({
        outletId: outlet.id,
        customerId: suppressedCustomer.id,
        plateNumber: "B 9002 XY",
        normalizedPlate: "B9002XY",
        createdAt: oneSecondBefore(FINANCIAL_CUTOFF),
      })
      .returning({ id: vehicles.id }),
  );
  const boundaryVehicle = first(
    await db
      .insert(vehicles)
      .values({
        outletId: outlet.id,
        customerId: boundaryCustomer.id,
        plateNumber: "B 9003 XY",
        normalizedPlate: "B9003XY",
        createdAt: FINANCIAL_CUTOFF,
      })
      .returning({ id: vehicles.id }),
  );
  const oldTransaction = first(
    await db
      .insert(serviceTransactions)
      .values({
        outletId: outlet.id,
        customerId: countedCustomer.id,
        vehicleId: countedVehicle.id,
        invoiceNumber: "INV-RET-OLD",
        subtotal: "100.00",
        total: "100.00",
        createdBy: owner.id,
        createdAt: oneSecondBefore(FINANCIAL_CUTOFF),
        updatedAt: oneSecondBefore(FINANCIAL_CUTOFF),
      })
      .returning({ id: serviceTransactions.id }),
  );
  const boundaryTransaction = first(
    await db
      .insert(serviceTransactions)
      .values({
        outletId: outlet.id,
        customerId: boundaryCustomer.id,
        vehicleId: boundaryVehicle.id,
        invoiceNumber: "INV-RET-BOUNDARY",
        subtotal: "100.00",
        total: "100.00",
        createdBy: owner.id,
        createdAt: FINANCIAL_CUTOFF,
        updatedAt: FINANCIAL_CUTOFF,
      })
      .returning({ id: serviceTransactions.id }),
  );
  const recentTransaction = first(
    await db
      .insert(serviceTransactions)
      .values({
        outletId: outlet.id,
        customerId: suppressedCustomer.id,
        vehicleId: suppressedVehicle.id,
        invoiceNumber: "INV-RET-RECENT",
        subtotal: "100.00",
        total: "100.00",
        createdBy: owner.id,
        createdAt: RECENT,
        updatedAt: RECENT,
      })
      .returning({ id: serviceTransactions.id }),
  );

  await db.insert(serviceTransactionItems).values([
    {
      transactionId: oldTransaction.id,
      lineType: "labour",
      description: "Retention old line",
      quantity: "1",
      unitPrice: "100.00",
      lineTotal: "100.00",
      createdAt: oneSecondBefore(FINANCIAL_CUTOFF),
    },
    {
      transactionId: boundaryTransaction.id,
      lineType: "labour",
      description: "Retention boundary line",
      quantity: "1",
      unitPrice: "100.00",
      lineTotal: "100.00",
      createdAt: FINANCIAL_CUTOFF,
    },
  ]);

  await db.insert(payments).values([
    {
      outletId: outlet.id,
      transactionId: oldTransaction.id,
      method: "cash",
      amount: "100.00",
      paidAt: oneSecondBefore(FINANCIAL_CUTOFF),
      createdBy: owner.id,
    },
    {
      outletId: outlet.id,
      transactionId: boundaryTransaction.id,
      method: "cash",
      amount: "100.00",
      paidAt: FINANCIAL_CUTOFF,
      createdBy: owner.id,
    },
  ]);
  const recentPayment = first(
    await db
      .insert(payments)
      .values({
        outletId: outlet.id,
        transactionId: recentTransaction.id,
        method: "cash",
        amount: "100.00",
        paidAt: RECENT,
        createdBy: owner.id,
      })
      .returning({ id: payments.id }),
  );

  const oldOrder = first(
    await db
      .insert(purchaseOrders)
      .values({
        outletId: outlet.id,
        supplierId: supplier.id,
        poNumber: "PO-RET-OLD",
        orderDate: oneSecondBefore(FINANCIAL_CUTOFF),
        total: "100.00",
        createdBy: owner.id,
      })
      .returning({ id: purchaseOrders.id }),
  );
  const boundaryOrder = first(
    await db
      .insert(purchaseOrders)
      .values({
        outletId: outlet.id,
        supplierId: supplier.id,
        poNumber: "PO-RET-BOUNDARY",
        orderDate: FINANCIAL_CUTOFF,
        total: "100.00",
        createdBy: owner.id,
      })
      .returning({ id: purchaseOrders.id }),
  );
  await db.insert(goodsReceipts).values([
    {
      outletId: outlet.id,
      purchaseOrderId: oldOrder.id,
      receiptNumber: "GR-RET-OLD",
      receivedAt: oneSecondBefore(FINANCIAL_CUTOFF),
      receivedBy: owner.id,
    },
    {
      outletId: outlet.id,
      purchaseOrderId: boundaryOrder.id,
      receiptNumber: "GR-RET-BOUNDARY",
      receivedAt: FINANCIAL_CUTOFF,
      receivedBy: owner.id,
    },
  ]);

  const oldInvoice = first(
    await db
      .insert(supplierInvoices)
      .values({
        outletId: outlet.id,
        supplierId: supplier.id,
        invoiceNumber: "SI-RET-OLD",
        issuedAt: oneSecondBefore(FINANCIAL_CUTOFF),
        dueDate: "2030-01-01",
        total: "100.00",
      })
      .returning({ id: supplierInvoices.id }),
  );
  const boundaryInvoice = first(
    await db
      .insert(supplierInvoices)
      .values({
        outletId: outlet.id,
        supplierId: supplier.id,
        invoiceNumber: "SI-RET-BOUNDARY",
        issuedAt: FINANCIAL_CUTOFF,
        dueDate: "2030-01-01",
        total: "100.00",
      })
      .returning({ id: supplierInvoices.id }),
  );
  await db.insert(supplierPayments).values([
    {
      outletId: outlet.id,
      supplierInvoiceId: oldInvoice.id,
      amount: "50.00",
      method: "transfer",
      paidAt: oneSecondBefore(FINANCIAL_CUTOFF),
      createdBy: owner.id,
    },
    {
      outletId: outlet.id,
      supplierInvoiceId: boundaryInvoice.id,
      amount: "50.00",
      method: "transfer",
      paidAt: FINANCIAL_CUTOFF,
      createdBy: owner.id,
    },
  ]);

  await db.insert(stockMovements).values([
    {
      outletId: outlet.id,
      partId: part.id,
      type: "opening",
      quantityDelta: "1.000",
      unitCost: "10.00",
      createdBy: owner.id,
      createdAt: oneSecondBefore(FINANCIAL_CUTOFF),
    },
    {
      outletId: outlet.id,
      partId: part.id,
      type: "opening",
      quantityDelta: "2.000",
      unitCost: "10.00",
      createdBy: owner.id,
      createdAt: FINANCIAL_CUTOFF,
    },
  ]);
  await db
    .insert(inventoryStock)
    .values({ outletId: outlet.id, partId: part.id, quantityOnHand: "5.000" });

  await db.insert(mechanics).values([
    {
      outletId: outlet.id,
      name: "Retired Mechanic",
      isActive: false,
      updatedAt: oneSecondBefore(STAFF_CUTOFF),
    },
    {
      outletId: outlet.id,
      name: "Boundary Mechanic",
      isActive: false,
      updatedAt: STAFF_CUTOFF,
    },
    {
      outletId: outlet.id,
      name: "Active Mechanic",
      isActive: true,
      updatedAt: oneSecondBefore(STAFF_CUTOFF),
    },
  ]);

  await db.insert(importJobs).values([
    {
      outletId: outlet.id,
      type: "customers",
      status: "validated",
      createdBy: owner.id,
      createdAt: oneSecondBefore(IMPORT_CUTOFF),
    },
    {
      outletId: outlet.id,
      type: "customers",
      status: "validated",
      createdBy: owner.id,
      createdAt: IMPORT_CUTOFF,
    },
  ]);

  await db.insert(auditEvents).values([
    {
      outletId: outlet.id,
      actorUserId: owner.id,
      action: "fixture.export",
      entityType: "export",
      entityId: null,
      createdAt: oneSecondBefore(STAFF_CUTOFF),
    },
    {
      outletId: outlet.id,
      actorUserId: owner.id,
      action: "fixture.transaction",
      entityType: "service_transaction",
      entityId: recentTransaction.id,
      createdAt: oneSecondBefore(STAFF_CUTOFF),
    },
    {
      outletId: outlet.id,
      actorUserId: owner.id,
      action: "fixture.payment",
      entityType: "payment",
      entityId: recentPayment.id,
      createdAt: oneSecondBefore(STAFF_CUTOFF),
    },
    {
      outletId: outlet.id,
      actorUserId: owner.id,
      action: "fixture.retired-transaction",
      entityType: "service_transaction",
      entityId: oldTransaction.id,
      createdAt: oneSecondBefore(STAFF_CUTOFF),
    },
    {
      outletId: outlet.id,
      actorUserId: owner.id,
      action: "fixture.boundary",
      entityType: "export",
      entityId: null,
      createdAt: STAFF_CUTOFF,
    },
  ]);

  return {
    oldTransactionId: oldTransaction.id,
    recentTransactionId: recentTransaction.id,
    recentPaymentId: recentPayment.id,
  };
}

async function createBackupFixture(): Promise<void> {
  backupRoot = await mkdtemp(join(tmpdir(), "wp7-retention-"));
  backupDir = join(backupRoot, "backups");
  emptyBackupDir = join(backupRoot, "empty-backups");
  missingBackupDir = join(backupRoot, "missing-backups");

  await mkdir(join(backupDir, "weekly"), { recursive: true });
  await mkdir(emptyBackupDir);

  const dailyOne = join(backupDir, "workshop-pos-20261201T000000Z.dump");
  const dailyTwo = join(backupDir, "workshop-pos-20261202T000000Z.dump.age");
  const weeklyOne = join(backupDir, "weekly", "workshop-pos-week-2026-W49.dump");
  const weeklyTwo = join(backupDir, "weekly", "workshop-pos-week-2026-W48.dump.age");

  await writeFile(dailyOne, "synthetic backup");
  await writeFile(dailyTwo, "synthetic backup");
  await writeFile(weeklyOne, "synthetic backup");
  await writeFile(weeklyTwo, "synthetic backup");
  await utimes(
    dailyOne,
    new Date("2026-12-01T00:00:00.000Z"),
    new Date("2026-12-01T00:00:00.000Z"),
  );
  await utimes(
    dailyTwo,
    new Date("2026-12-02T00:00:00.000Z"),
    new Date("2026-12-02T00:00:00.000Z"),
  );
  await utimes(
    weeklyOne,
    new Date("2026-11-30T00:00:00.000Z"),
    new Date("2026-11-30T00:00:00.000Z"),
  );
  await utimes(
    weeklyTwo,
    new Date("2026-11-23T00:00:00.000Z"),
    new Date("2026-11-23T00:00:00.000Z"),
  );

  // Non-matching names, a directory with a matching name, and a symlink are ignored.
  await writeFile(join(backupDir, "notes.txt"), "not a backup");
  await writeFile(join(backupDir, "workshop-pos-week-2026-W49.dump"), "wrong depth");
  await writeFile(join(backupDir, "weekly", "random.dump"), "not a backup");
  await mkdir(join(backupDir, "workshop-pos-20261204T000000Z.dump"));
  await symlink(dailyOne, join(backupDir, "workshop-pos-20261203T000000Z.dump"));
}

async function readReport(): Promise<RetentionReport> {
  return runRetentionReport({ connectionString: databaseUrl, asOf: AS_OF, backupDir });
}

async function integritySnapshot() {
  return (
    await getDb().execute(sql`
      SELECT
        (SELECT count(*)::int FROM service_transactions) AS tx_count,
        (SELECT coalesce(sum(total), 0)::text FROM service_transactions) AS tx_total,
        (SELECT coalesce(sum(tax_amount), 0)::text FROM service_transactions) AS tx_tax,
        (SELECT count(*)::int FROM service_transaction_items) AS item_count,
        (SELECT coalesce(sum(line_total), 0)::text FROM service_transaction_items) AS item_total,
        (SELECT count(*)::int FROM payments) AS payment_count,
        (SELECT coalesce(sum(amount), 0)::text FROM payments) AS payment_total,
        (SELECT count(*)::int FROM stock_movements) AS movement_count,
        (SELECT coalesce(sum(quantity_delta), 0)::text FROM stock_movements) AS movement_delta,
        (SELECT count(*)::int FROM inventory_stock) AS stock_count,
        (SELECT coalesce(sum(quantity_on_hand), 0)::text FROM inventory_stock) AS stock_quantity,
        (SELECT count(*)::int FROM audit_events) AS audit_count,
        (SELECT md5(coalesce(string_agg(id::text || '|' || created_at::text, ',' ORDER BY id), ''))
           FROM audit_events) AS audit_digest
    `)
  ).rows;
}

function migrationTree(): string[] {
  const root = fileURLToPath(new URL("../../../../drizzle", import.meta.url));
  const files: string[] = [];
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(absolute, relative);
        continue;
      }
      const digest = createHash("sha256").update(readFileSync(absolute)).digest("hex");
      files.push(`${relative}:${statSync(absolute).size}:${digest}`);
    }
  };
  walk(root, "");
  return files.sort();
}

beforeAll(async () => {
  await resetDatabase();
  seedIds = await seedRetentionFixture();
  await createBackupFixture();
});

afterAll(async () => {
  await rm(backupRoot, { recursive: true, force: true });
  await closeDb();
});

describe("retention report", () => {
  it("counts only records strictly older than the exact cutoffs", async () => {
    const report = await readReport();

    expect(report.report).toBe("retention");
    expect(report.mode).toBe("report-only");
    expect(report.policyVersion).toBe("personal-data-2026-12-06");
    expect(report.asOf).toBe("2026-12-07T00:00:00.000Z");
    expect(report.cutoffs).toEqual({
      financial: "2016-12-07T00:00:00.000Z",
      customerContact: "2021-12-07T00:00:00.000Z",
      vehicle: "2016-12-07T00:00:00.000Z",
      staff: "2024-12-07T00:00:00.000Z",
      audit: "2024-12-07T00:00:00.000Z",
      import: "2026-09-08T00:00:00.000Z",
    });
    expect(report.counts.financial).toEqual({
      serviceTransactions: 1,
      serviceTransactionItems: 1,
      payments: 1,
      purchaseOrders: 1,
      goodsReceipts: 1,
      supplierInvoices: 1,
      supplierPayments: 1,
      stockMovements: 1,
    });
    expect(report.counts.customerContact).toBe(1);
    expect(report.counts.vehicleIdentifiers).toBe(1);
    expect(report.counts.staffAccounts).toBe(1);
    expect(report.counts.mechanics).toBe(1);
    expect(report.counts.auditEvents).toBe(2);
    expect(report.counts.importSummaries).toBe(1);
  });

  it("suppresses old customers, vehicles, staff, and audit rows with a retention link", async () => {
    const report = await readReport();
    expect(report.counts.customerContact).toBe(1);
    expect(report.counts.vehicleIdentifiers).toBe(1);
    expect(report.counts.staffAccounts).toBe(1);
    expect(report.counts.auditEvents).toBe(2);
    expect(seedIds.oldTransactionId).toBeTruthy();
  });

  it("counts backup files from metadata and ignores symlinks and unrelated names", async () => {
    const report = await readReport();
    expect(report.counts.backups).toEqual({
      daily: 2,
      weekly: 2,
      oldest: "2026-11-23T00:00:00.000Z",
      newest: "2026-12-02T00:00:00.000Z",
    });
    expect(report.warnings).toEqual([]);
  });

  it("warns when the backup directory is absent and never creates it", async () => {
    const report = await runRetentionReport({
      connectionString: databaseUrl,
      asOf: AS_OF,
      backupDir: missingBackupDir,
    });
    expect(report.counts.backups).toEqual({ daily: 0, weekly: 0, oldest: null, newest: null });
    expect(report.warnings).toEqual(["backup_dir_missing"]);
    await expect(stat(missingBackupDir)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("warns when only the weekly directory is absent", async () => {
    const report = await runRetentionReport({
      connectionString: databaseUrl,
      asOf: AS_OF,
      backupDir: emptyBackupDir,
    });
    expect(report.counts.backups).toEqual({ daily: 0, weekly: 0, oldest: null, newest: null });
    expect(report.warnings).toEqual(["weekly_dir_missing"]);
  });

  it("is idempotent and leaves financial, stock, and audit integrity unchanged", async () => {
    const beforeIntegrity = await integritySnapshot();
    const beforeMigrations = migrationTree();

    const firstReport = await readReport();
    const secondReport = await readReport();

    expect(secondReport).toEqual(firstReport);
    expect(await integritySnapshot()).toEqual(beforeIntegrity);
    expect(migrationTree()).toEqual(beforeMigrations);
  });

  it("rejects writes on the dedicated client with SQLSTATE 25006", async () => {
    const client = createRetentionClient(databaseUrl);
    await client.connect();
    try {
      await client.query("BEGIN TRANSACTION READ ONLY");
      const mode = await client.query<{ transaction_read_only: string }>(
        "SHOW transaction_read_only",
      );
      expect(mode.rows[0]?.transaction_read_only).toBe("on");
      const timezone = await client.query<{ TimeZone: string }>("SHOW timezone");
      expect(timezone.rows[0]?.TimeZone).toBe("UTC");

      let sqlState: string | undefined;
      try {
        await client.query("CREATE TABLE wp7_retention_probe (id integer)");
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          typeof error.code === "string"
        ) {
          sqlState = error.code;
        }
      }
      expect(sqlState).toBe("25006");
      await client.query("ROLLBACK");
    } finally {
      await client.end();
    }

    const probe = await getDb().execute<{ name: string | null }>(
      sql`SELECT to_regclass('public.wp7_retention_probe')::text AS name`,
    );
    expect(probe.rows[0]?.name).toBeNull();
  });

  it("prints counts only, with no PII, paths, or record values", async () => {
    const report = await readReport();
    const serialized = JSON.stringify(report);
    for (const forbidden of [
      "@",
      "/",
      backupDir,
      "Retention Customer",
      "0800-0000",
      "B 9001 XY",
      "INV-RET-OLD",
      "Retention Supplier",
      "Retention Outlet",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }

    const text = formatRetentionReportText(report);
    expect(text).toContain("retention report-only");
    expect(text).toContain("asOf=2026-12-07T00:00:00.000Z");
    expect(text).toContain("financial.serviceTransactions=1");
    expect(text).toContain("customerContact=1");
    expect(text).toContain("backups.daily=2");
    expect(text).not.toContain(backupDir);
    expect(text).not.toContain("@");
  });
});
