import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pgErrorInfo } from "./helpers.ts";
import {
  closeTestDatabase,
  migrateTestDatabase,
  resetPublicSchema,
  type TestDatabaseHandle,
} from "./helpers.ts";

const MIGRATION_0004 = fileURLToPath(
  new URL("../drizzle/0004_p1_outlet_ownership.sql", import.meta.url),
);

let handle: TestDatabaseHandle | undefined;

async function appliedMigrationCount(pool: TestDatabaseHandle["pool"]): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    "select count(*)::text as count from drizzle.__drizzle_migrations",
  );
  return Number(rows[0]?.count ?? "0");
}

/**
 * Runs the real migration file statement-by-statement, the same way the
 * drizzle migrator splits on `--> statement-breakpoint`. Used to prove the
 * fail-closed preflight artifact, not a reimplementation of it.
 */
async function runMigrationFile(
  pool: TestDatabaseHandle["pool"],
  path: string,
): Promise<void> {
  const script = await readFile(path, "utf8");
  for (const statement of script
    .split("--> statement-breakpoint")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)) {
    await pool.query(statement);
  }
}

beforeAll(async () => {
  await resetPublicSchema();
});

afterAll(async () => {
  if (handle) await closeTestDatabase(handle);
});

describe("migrations", () => {
  it("applies the schema and guard migrations", async () => {
    handle = await migrateTestDatabase();

    expect(await appliedMigrationCount(handle.pool)).toBe(7);

    const { rows: tableRows } = await handle.pool.query<{ count: string }>(
      `select count(*)::text as count
         from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    expect(Number(tableRows[0]?.count ?? "0")).toBe(24);

    const { rows: triggerRows } = await handle.pool.query<{ tgname: string }>(
      `select tgname from pg_trigger where not tgisinternal order by tgname`,
    );
    expect(triggerRows.map((row) => row.tgname)).toEqual([
      "audit_log_append_only_guard",
      "audit_log_server_created_at",
      "order_lines_paid_immutable_guard",
      "order_status_events_server_created_at",
      "orders_paid_immutable_guard",
      "payments_paid_immutable_guard",
      "refunds_full_refund_guard",
      "stock_ledger_append_only_guard",
      "stock_ledger_server_created_at",
      "stock_transfers_append_only_guard",
      "stock_transfers_reference_guard",
    ]);
  });

  it("is a no-op when run a second time", async () => {
    if (!handle) throw new Error("first migration test did not run");
    const before = await appliedMigrationCount(handle.pool);

    const second = await migrateTestDatabase();
    try {
      expect(await appliedMigrationCount(second.pool)).toBe(before);
    } finally {
      await closeTestDatabase(second);
    }
  });

  it("fails closed with the P2 reset message on a true legacy non-empty schema", async () => {
    if (!handle) throw new Error("first migration test did not run");

    await resetPublicSchema();
    for (const file of [
      "0000_init.sql",
      "0001_append_only_guard.sql",
      "0002_financial_history_guard.sql",
      "0003_payment_move_guard.sql",
    ]) {
      await runMigrationFile(
        handle.pool,
        fileURLToPath(new URL(`../drizzle/${file}`, import.meta.url)),
      );
    }

    await handle.pool.query(
      `insert into public.businesses (id, name) values ($1, 'Bengkel Legacy')`,
      ["f2000000-0000-4000-8000-000000000001"],
    );
    await handle.pool.query(
      `insert into public.outlets (id, business_id, name) values ($1, $2, 'Outlet Legacy')`,
      ["f2000000-0000-4000-8000-000000000002", "f2000000-0000-4000-8000-000000000001"],
    );
    await handle.pool.query(
      `insert into public.customers (business_id, name, phone)
       values ($1, 'Pelanggan Legacy', '081200001234')`,
      ["f2000000-0000-4000-8000-000000000001"],
    );
    await handle.pool.query(
      `insert into public.vehicles (business_id, customer_id, normalized_plate, brand, model)
       select $1, id, 'B1234XYZ', 'Honda', 'Beat 110'
         from public.customers
        where phone = '081200001234'`,
      ["f2000000-0000-4000-8000-000000000001"],
    );

    const failure = await runMigrationFile(handle.pool, MIGRATION_0004).then(
      () => null,
      (error: unknown) => pgErrorInfo(error),
    );

    expect(failure?.code).toBe("P0001");
    expect(failure?.message).toContain("P1 outlet-ownership migration aborted");
    expect(failure?.message).toContain("Reset and reseed");
    expect(failure?.message).toContain("P2");
    expect(failure?.message).toContain("1 row(s)");

    // The preflight is statement 1, so no DDL from 0004 ran.
    const { rows } = await handle.pool.query<{ count: string }>(
      `select count(*)::text as count
         from information_schema.columns
        where table_schema = 'public'
          and table_name in ('customers', 'vehicles')
          and column_name = 'outlet_id'`,
    );
    expect(rows[0]?.count).toBe("0");
  });
});
