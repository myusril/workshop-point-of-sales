/** Better Auth surfaces HTTP 429 as an error object rather than throwing. */
export function isRateLimitError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("status" in error && error.status === 429) return true;
  if ("code" in error && error.code === "TOO_MANY_REQUESTS") return true;
  return false;
}
