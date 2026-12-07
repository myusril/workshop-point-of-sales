import { ApiRequestError } from "@/lib/api-client";

export type Capability = "till" | "mechanic";
export type CapabilityStatus = "loading" | "ready" | "blocked" | "error";

export type CapabilityProbeResult =
  | { status: "ready"; capability: Capability }
  | { status: "blocked" }
  | { status: "error"; message: string }
  | { status: "unauthorized" };

/**
 * The server does not project the outlet role to mobile (B1). Capability is
 * derived from the existing role-scoped transaction list:
 *   owner / 200      -> till
 *   403 TRANSACTION_READ_FORBIDDEN -> mechanic
 *   404              -> outlet unavailable (blocked)
 *   anything else    -> error, never guess
 */
export function deriveCapability(options: {
  isOwner: boolean;
  error: unknown | null;
}): CapabilityProbeResult {
  if (options.isOwner) return { status: "ready", capability: "till" };
  if (options.error === null) return { status: "ready", capability: "till" };

  if (!(options.error instanceof ApiRequestError)) {
    return { status: "error", message: "Gagal memeriksa akses. Periksa koneksi." };
  }

  if (options.error.kind === "unauthorized") return { status: "unauthorized" };
  if (options.error.kind === "not-found") return { status: "blocked" };
  if (options.error.kind === "forbidden" && options.error.code === "TRANSACTION_READ_FORBIDDEN") {
    return { status: "ready", capability: "mechanic" };
  }
  return { status: "error", message: "Gagal memeriksa akses. Periksa koneksi." };
}
