import { uuidSchema } from "@workshop/contracts";
import { validationFailed } from "./errors";
import type { ApiError } from "./errors";

export type DecodedCursor = { keys: (string | null)[]; id: string };

const CURSOR_VERSION = 1;

export function encodeCursor(keys: (string | null)[], id: string): string {
  return Buffer.from(JSON.stringify({ v: CURSOR_VERSION, k: keys, id }), "utf8").toString(
    "base64url",
  );
}

/** Decodes an opaque list cursor; malformed input is a 422 on the `cursor` path. */
export function decodeCursor(cursor: string): DecodedCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("v" in parsed) ||
    parsed.v !== CURSOR_VERSION ||
    !("k" in parsed) ||
    !Array.isArray(parsed.k) ||
    !parsed.k.every((value) => value === null || typeof value === "string") ||
    !("id" in parsed) ||
    typeof parsed.id !== "string" ||
    !uuidSchema.safeParse(parsed.id).success
  ) {
    throw invalidCursor();
  }
  return { keys: parsed.k as (string | null)[], id: parsed.id };
}

export function cursorDate(value: string | null): Date {
  if (value === null) throw invalidCursor();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw invalidCursor();
  return date;
}

export function cursorDateString(value: string | null): string {
  if (value === null) throw invalidCursor();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw invalidCursor();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw invalidCursor();
  }
  return value;
}

export function cursorString(value: string | null): string {
  if (value === null) throw invalidCursor();
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) throw invalidCursor();
  }
  return value;
}

function invalidCursor(): ApiError {
  return validationFailed([{ path: "cursor", message: "Cursor tidak valid" }]);
}
