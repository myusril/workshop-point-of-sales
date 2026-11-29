import { and, eq } from "drizzle-orm";

import {
  auditDenial,
  AuthError,
  CROSS_OUTLET_MESSAGE,
  type AuthContext,
  type RbacAction,
} from "@workshop-pos/auth";
import { outlets, type Database, type OutletScope } from "@workshop-pos/db";

/**
 * P3 outlet scope (ADR-0002 §9, DEC-0025).
 *
 * One request reads or writes exactly one outlet: the session's active outlet.
 * Owner/Admin have no business-wide path — they switch the active outlet first.
 * A caller-supplied outlet id is never authority; it must equal the active
 * outlet or it is denied. Cross-outlet denials are audited without the other
 * outlet's data.
 *
 * Repeated scoped misses are throttled in-process per actor + action (the same
 * bounded-map pattern as the login IP throttle). The budget is charged for
 * absent and other-outlet ids alike and checked after the scoped lookup, so a
 * blocked caller gets the same generic `429` for either id and cannot use the
 * throttle as an existence oracle. Counting audit rows instead would leak:
 * only foreign ids would ever reach the counter.
 */
export const SCOPE_MISS_BUDGET = {
  /** Scoped misses by one actor + action inside the window before a 429. */
  maxMisses: 5,
  windowMs: 10 * 60 * 1000,
  /** Hard cap on in-memory keys, matching the login IP throttle bound. */
  maxEntries: 10_000,
} as const;

const MISSING_ACTIVE_OUTLET_MESSAGE =
  "Outlet aktif belum dipilih. Pilih outlet terlebih dahulu.";
const UNAVAILABLE_ACTIVE_OUTLET_MESSAGE =
  "Outlet aktif tidak tersedia. Pilih outlet lain atau hubungi Pemilik.";

export interface ActiveOutlet {
  businessId: string;
  outletId: string;
  scope: OutletScope;
}

interface MissEntry {
  windowStartedAt: number;
  count: number;
}

const misses = new Map<string, MissEntry>();

function missKey(context: AuthContext, action: RbacAction): string {
  return `${context.user.id}\u0000${action}`;
}

function pruneMisses(now: number): void {
  for (const [key, entry] of misses) {
    if (now - entry.windowStartedAt >= SCOPE_MISS_BUDGET.windowMs) {
      misses.delete(key);
    }
  }

  while (misses.size > SCOPE_MISS_BUDGET.maxEntries) {
    let oldestKey: string | null = null;
    let oldestStart = Number.POSITIVE_INFINITY;
    for (const [key, entry] of misses) {
      if (entry.windowStartedAt < oldestStart) {
        oldestStart = entry.windowStartedAt;
        oldestKey = key;
      }
    }
    if (oldestKey === null) break;
    misses.delete(oldestKey);
  }
}

/**
 * Charges one scoped miss (absent or other-outlet id) to the actor + action,
 * then answers `429` once the window budget is exhausted. Call this only after
 * the active-outlet lookup returned no row, so a successful read is never
 * throttled and both miss kinds take the same path.
 */
export function chargeScopedMiss(
  context: AuthContext,
  action: RbacAction,
  now: Date = new Date(),
): void {
  const nowMs = now.getTime();
  pruneMisses(nowMs);

  const key = missKey(context, action);
  const existing = misses.get(key);
  const entry =
    existing && nowMs - existing.windowStartedAt < SCOPE_MISS_BUDGET.windowMs
      ? existing
      : { windowStartedAt: nowMs, count: 0 };

  entry.count += 1;
  misses.set(key, entry);

  if (entry.count <= SCOPE_MISS_BUDGET.maxMisses) return;

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil(
      (entry.windowStartedAt + SCOPE_MISS_BUDGET.windowMs - nowMs) / 1000,
    ),
  );
  throw new AuthError(
    "RATE_LIMITED",
    "Terlalu banyak percobaan akses data. Coba lagi nanti.",
    { retryAfterSeconds },
  );
}

/** Test/ops hook: clears every in-process miss counter. */
export function resetScopeMissBudget(): void {
  misses.clear();
}

/**
 * Resolves the only writable/readable outlet for this request. The outlet must
 * be assigned to the actor and still active in the database; a missing,
 * unassigned, or deactivated active outlet is denied rather than widened to
 * another assigned outlet.
 */
export async function requireActiveOutlet(
  db: Database,
  context: AuthContext,
): Promise<ActiveOutlet> {
  const businessId = context.user.businessId;
  const outletId = context.activeOutletId?.trim() ?? "";

  if (outletId.length === 0) {
    throw AuthError.forbidden(MISSING_ACTIVE_OUTLET_MESSAGE);
  }
  if (!context.outletIds.includes(outletId)) {
    throw AuthError.forbidden(UNAVAILABLE_ACTIVE_OUTLET_MESSAGE);
  }

  const [row] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(
      and(
        eq(outlets.id, outletId),
        eq(outlets.businessId, businessId),
        eq(outlets.isActive, true),
      ),
    )
    .limit(1);

  if (!row) {
    throw AuthError.forbidden(UNAVAILABLE_ACTIVE_OUTLET_MESSAGE);
  }

  return {
    businessId,
    outletId,
    scope: { businessId, outletIds: [outletId] },
  };
}

export interface DenialTarget {
  action: RbacAction;
  entityType: string;
  entityId: string;
}

/**
 * Audits one cross-outlet denial. The payload carries the actor, the denied
 * action, the target resource, and the requested outlet id only — never the
 * other outlet's customer, phone, plate, or any other record content. The
 * audit is written outside the caller's transaction so a rolled-back mutation
 * cannot erase the denial.
 */
export async function recordCrossOutletDenial(
  db: Database,
  context: AuthContext,
  input: DenialTarget & { requestedOutletId: string },
): Promise<void> {
  await auditDenial(db, context, {
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    outletId: input.requestedOutletId,
    crossOutlet: true,
    reason: `cross-outlet ${input.action}`,
  });
}

/**
 * A direct record id that exists only in another outlet must answer exactly
 * like a missing id. Callers charge the miss first (so absent and foreign ids
 * share the same `429` threshold), then use this helper to audit before the
 * generic not-found response.
 */
export async function denyForeignRecord(
  db: Database,
  context: AuthContext,
  input: DenialTarget & { requestedOutletId: string; notFoundMessage: string },
): Promise<never> {
  await recordCrossOutletDenial(db, context, input);
  throw AuthError.notFound(input.notFoundMessage);
}

/**
 * Rejects a caller-supplied outlet id that is not the active outlet. An
 * assigned-but-inactive outlet is a cross-outlet attempt (audited, 403). An id
 * outside the business answers the generic not-found so no business outlet
 * inventory leaks.
 */
export async function assertRequestedOutletIsActive(
  db: Database,
  context: AuthContext,
  activeOutletId: string,
  requestedOutletId: string | null | undefined,
  target: DenialTarget,
): Promise<void> {
  const requested = requestedOutletId?.trim() ?? "";
  if (requested.length === 0 || requested === activeOutletId) return;

  let known = context.outletIds.includes(requested);
  if (!known) {
    const [row] = await db
      .select({ id: outlets.id })
      .from(outlets)
      .where(
        and(
          eq(outlets.id, requested),
          eq(outlets.businessId, context.user.businessId),
        ),
      )
      .limit(1);
    known = row !== undefined;
  }

  if (!known) {
    throw AuthError.notFound("Outlet tidak ditemukan.");
  }

  // The caller named an outlet they know about: charge the same budget as a
  // record miss so repeated outlet probing is bounded, then deny uniformly.
  chargeScopedMiss(context, target.action);
  await recordCrossOutletDenial(db, context, {
    ...target,
    requestedOutletId: requested,
  });
  throw AuthError.forbidden(CROSS_OUTLET_MESSAGE);
}
