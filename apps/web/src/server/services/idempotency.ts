import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/index";
import { getDb } from "../db/index";
import { idempotencyKeys } from "../db/schema";
import { ApiError } from "../errors";

/** Drizzle transaction handle shared by the idempotent create callbacks. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

/**
 * Reads and validates `Idempotency-Key` before any body parse or DB write.
 * The key is never included in an error, log, or audit record.
 */
export function requireIdempotencyKey(request: Request): string {
  const key = request.headers.get("idempotency-key");
  if (key === null || key.length === 0) {
    throw new ApiError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Idempotency-Key header is required for this request",
    );
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new ApiError(
      400,
      "IDEMPOTENCY_KEY_INVALID",
      "Idempotency-Key must be 8-128 characters and contain only letters, digits, '.', '_', ':', or '-'",
    );
  }
  return key;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return JSON.stringify(value ?? null);
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const entries = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
  return `{${entries.join(",")}}`;
}

/** Stable-key JSON over the request scope and body, hashed with SHA-256. */
export function hashIdempotentRequest(scope: string, input: unknown): string {
  return createHash("sha256")
    .update(`${scope}\n${stableStringify(input)}`)
    .digest("hex");
}

export function idempotencyHeaders(replayed: boolean): Record<string, string> {
  return replayed ? { "Idempotency-Replayed": "true" } : {};
}

export type IdempotentCreateOptions<T> = {
  actorId: string;
  endpoint: string;
  key: string;
  scope: string;
  input: unknown;
  create: (tx: Tx) => Promise<{ value: T; ref: string }>;
  replay: (tx: Tx, ref: string) => Promise<T>;
};

/**
 * One atomic business write per (actor, endpoint, key). A conflicting insert
 * waits for the winning transaction, then replays its current projection.
 * Failed creates roll back the key row together with the business write.
 */
export async function idempotentCreate<T>({
  actorId,
  endpoint,
  key,
  scope,
  input,
  create,
  replay,
}: IdempotentCreateOptions<T>): Promise<{ value: T; replayed: boolean }> {
  const requestHash = hashIdempotentRequest(scope, input);
  return getDb().transaction(async (tx) => {
    const inserted = await tx
      .insert(idempotencyKeys)
      .values({ userId: actorId, endpoint, key, requestHash })
      .onConflictDoNothing()
      .returning({ id: idempotencyKeys.id });

    const insertedRow = inserted[0];
    if (insertedRow) {
      const result = await create(tx);
      await tx
        .update(idempotencyKeys)
        .set({ resultRef: result.ref })
        .where(eq(idempotencyKeys.id, insertedRow.id));
      return { value: result.value, replayed: false };
    }

    const [existing] = await tx
      .select({
        requestHash: idempotencyKeys.requestHash,
        resultRef: idempotencyKeys.resultRef,
      })
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, actorId),
          eq(idempotencyKeys.endpoint, endpoint),
          eq(idempotencyKeys.key, key),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new ApiError(
        409,
        "IDEMPOTENCY_KEY_IN_PROGRESS",
        "The original request is still in progress; retry shortly",
      );
    }
    if (existing.requestHash !== requestHash) {
      throw new ApiError(
        409,
        "IDEMPOTENCY_KEY_CONFLICT",
        "This Idempotency-Key was already used with a different request body",
      );
    }
    if (!existing.resultRef) {
      throw new ApiError(
        409,
        "IDEMPOTENCY_KEY_IN_PROGRESS",
        "The original request is still in progress; retry shortly",
      );
    }
    return { value: await replay(tx, existing.resultRef), replayed: true };
  });
}
