import type { Database } from "../apps/web/src/server/db/index";
import { serviceCatalogue } from "../apps/web/src/server/db/schema";

export const DEMO_SERVICES = [
  { name: "Ganti Oli Mesin", defaultPrice: "250000.00", sortOrder: 10 },
  { name: "Servis Rem", defaultPrice: "300000.00", sortOrder: 20 },
  { name: "Tune Up Mesin", defaultPrice: "450000.00", sortOrder: 30 },
  { name: "Ganti Filter Udara", defaultPrice: "150000.00", sortOrder: 40 },
  { name: "Cek Kaki-Kaki", defaultPrice: "200000.00", sortOrder: 50 },
  { name: "Servis AC", defaultPrice: "350000.00", sortOrder: 60 },
] as const;

/** Synthetic global services; reruns keep existing rows by unique name. */
export async function ensureDemoServices(db: Database): Promise<void> {
  await db
    .insert(serviceCatalogue)
    .values([...DEMO_SERVICES])
    .onConflictDoNothing({ target: serviceCatalogue.name });
}
