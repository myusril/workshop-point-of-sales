import { and, eq } from "drizzle-orm";
import { canAccessOutlet, type Actor } from "@workshop/domain";
import { getDb } from "../db/index";
import { outlets } from "../db/schema";
import { notFound } from "../errors";

export type ActiveOutlet = {
  id: string;
  code: string;
  name: string;
  taxRate: string;
  taxInclusive: boolean;
  isActive: boolean;
  receiptHeader: string | null;
  receiptFooter: string | null;
};

export const activeOutletColumns = {
  id: outlets.id,
  code: outlets.code,
  name: outlets.name,
  taxRate: outlets.taxRate,
  taxInclusive: outlets.taxInclusive,
  isActive: outlets.isActive,
  receiptHeader: outlets.receiptHeader,
  receiptFooter: outlets.receiptFooter,
};

/** Accessible, active outlet or 404 — never reveals another outlet's existence. */
export async function resolveActiveOutlet(actor: Actor, outletId: string): Promise<ActiveOutlet> {
  if (!canAccessOutlet(actor, outletId)) throw notFound("OUTLET_NOT_FOUND");
  const [row] = await getDb()
    .select(activeOutletColumns)
    .from(outlets)
    .where(and(eq(outlets.id, outletId), eq(outlets.isActive, true)))
    .limit(1);
  if (!row) throw notFound("OUTLET_NOT_FOUND");
  return row;
}

/** Item routes hide both a missing outlet and a missing row behind the resource code. */
export async function resolveActiveOutletOrNotFound(
  actor: Actor,
  outletId: string,
  code: string,
): Promise<ActiveOutlet> {
  try {
    return await resolveActiveOutlet(actor, outletId);
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 404) throw notFound(code);
    throw error;
  }
}
