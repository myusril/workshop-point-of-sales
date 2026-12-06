import { describe, expect, it } from "vitest";
import { isRateLimitError } from "./auth-error";

describe("isRateLimitError", () => {
  it("detects a 429 status", () => {
    expect(isRateLimitError({ status: 429 })).toBe(true);
  });

  it("detects the Better Auth rate-limit code", () => {
    expect(isRateLimitError({ code: "TOO_MANY_REQUESTS" })).toBe(true);
  });

  it("rejects non-rate-limit values", () => {
    expect(isRateLimitError({ status: 401 })).toBe(false);
    expect(isRateLimitError(null)).toBe(false);
    expect(isRateLimitError("429")).toBe(false);
  });
});
