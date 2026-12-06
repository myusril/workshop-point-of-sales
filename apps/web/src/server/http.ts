import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { z } from "zod";
import { getSessionActor, type SessionActor } from "./session";
import { ApiError, unauthorized, validationFailed } from "./errors";
import { getLogger } from "./logger";

export function ok<T>(data: T, status = 200): NextResponse<{ data: T }> {
  return NextResponse.json({ data }, { status });
}

export function okList<T>(data: T[], nextCursor?: string): NextResponse {
  return NextResponse.json(nextCursor === undefined ? { data } : { data, nextCursor });
}

export function xlsxResponse(buffer: Buffer, filename: string): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
      "content-length": String(buffer.byteLength),
      "cache-control": "no-store",
    },
  });
}

export function apiFailure(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(error.toEnvelope(), { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      validationFailed(
        error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      ).toEnvelope(),
      { status: 422 },
    );
  }
  const errorName = error instanceof Error ? error.name : "UnknownError";
  getLogger().error({ error: { name: errorName } }, "unhandled api error");
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } },
    { status: 500 },
  );
}

export async function readJson<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.infer<Schema>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw validationFailed(
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

export async function requireActor(request: Request): Promise<SessionActor> {
  const actor = await getSessionActor(request.headers);
  if (!actor) throw unauthorized();
  return actor;
}
