import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { getEnv } from "../env";
import * as schemaTables from "./schema";

export type Database = NodePgDatabase<typeof schemaTables>;

let pool: Pool | undefined;
let database: Database | undefined;

/** Lazily create the pool so build-time imports never open a connection. */
export function getDb(): Database {
  if (!database) {
    const env = getEnv();
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    database = drizzle(pool, { schema: schemaTables });
  }
  return database;
}

export async function checkDatabase(): Promise<void> {
  await getDb().execute(sql`select 1`);
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
    database = undefined;
  }
}
