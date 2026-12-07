import { ApiRequestError } from "@/lib/api-client";
import { deriveCapability } from "@/features/outlet/capability";

describe("capability probe", () => {
  it("makes an owner a till user without a probe", () => {
    expect(deriveCapability({ isOwner: true, error: new Error("ignored") })).toEqual({
      status: "ready",
      capability: "till",
    });
  });

  it("treats a successful role-scoped list as till", () => {
    expect(deriveCapability({ isOwner: false, error: null })).toEqual({
      status: "ready",
      capability: "till",
    });
  });

  it("maps the frozen mechanic 403 to mechanic", () => {
    expect(
      deriveCapability({
        isOwner: false,
        error: new ApiRequestError("forbidden", "Forbidden", 403, "TRANSACTION_READ_FORBIDDEN"),
      }),
    ).toEqual({ status: "ready", capability: "mechanic" });
  });

  it("never guesses from other 403s, network errors, or unknown errors", () => {
    expect(
      deriveCapability({
        isOwner: false,
        error: new ApiRequestError("forbidden", "Forbidden", 403, "OTHER"),
      }).status,
    ).toBe("error");
    expect(
      deriveCapability({
        isOwner: false,
        error: new ApiRequestError("network", "Offline"),
      }).status,
    ).toBe("error");
    expect(deriveCapability({ isOwner: false, error: new Error("boom") }).status).toBe("error");
  });

  it("maps 404 to blocked and 401 to unauthorized", () => {
    expect(
      deriveCapability({
        isOwner: false,
        error: new ApiRequestError("not-found", "Not found", 404),
      }).status,
    ).toBe("blocked");
    expect(
      deriveCapability({
        isOwner: false,
        error: new ApiRequestError("unauthorized", "Expired", 401),
      }).status,
    ).toBe("unauthorized");
  });
});
