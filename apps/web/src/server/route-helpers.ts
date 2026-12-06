import type { z } from "zod";
import { uuidSchema } from "@workshop/contracts";
import { notFound } from "./errors";

export function parseQuery<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): z.infer<Schema> {
  const params = new URL(request.url).searchParams;
  return schema.parse(Object.fromEntries(params.entries()));
}

export function requireUuidParam(value: string, code: string): string {
  if (!uuidSchema.safeParse(value).success) throw notFound(code);
  return value;
}
