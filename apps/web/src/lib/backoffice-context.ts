import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { MeResponse, OutletSummary } from "@workshop/contracts";
import { getSessionActor, type SessionActor } from "@/server/session";
import { getMe } from "@/server/services/me";
import { ACTIVE_OUTLET_COOKIE } from "./constants";
import { messages } from "./messages";

export type BackofficeRole = keyof typeof messages.roles;

export type BackofficeContext = {
  actor: SessionActor;
  user: MeResponse["data"]["user"];
  outlets: OutletSummary[];
  activeOutlet: OutletSummary | null;
  role: BackofficeRole;
  roleLabel: string;
  isOwner: boolean;
  canViewInventory: boolean;
  canUseSettings: boolean;
  canImportMasterData: boolean;
  canWriteCustomers: boolean;
  canReadCustomerPii: boolean;
  canManageParts: boolean;
  canAdjustStock: boolean;
  canReadStock: boolean;
  canImportParts: boolean;
};

function resolveRole(actor: SessionActor, activeOutlet: OutletSummary | null): BackofficeRole {
  if (actor.isOwner) return "owner";
  const membership = activeOutlet
    ? actor.memberships.find((item) => item.outletId === activeOutlet.id)
    : undefined;
  return membership?.role ?? "staff";
}

/**
 * Session, accessible outlets, active outlet, and UI permissions for the
 * back-office shell. Cached per request so layout and page share one lookup.
 */
export const getBackofficeContext = cache(async (): Promise<BackofficeContext | null> => {
  const actor = await getSessionActor(await headers());
  if (!actor) return null;

  const me = await getMe(actor);
  const store = await cookies();
  const requestedOutlet = store.get(ACTIVE_OUTLET_COOKIE)?.value;
  const activeOutlet =
    me.outlets.find((outlet) => outlet.id === requestedOutlet) ?? me.outlets[0] ?? null;
  const role = resolveRole(actor, activeOutlet);
  const isOwner = actor.isOwner;

  return {
    actor,
    user: me.user,
    outlets: me.outlets,
    activeOutlet,
    role,
    roleLabel: messages.roles[role],
    isOwner,
    canViewInventory: isOwner || role === "admin" || role === "cashier",
    canUseSettings: isOwner || role === "admin",
    canImportMasterData: isOwner || role === "admin",
    canWriteCustomers: isOwner || role === "admin" || role === "cashier",
    canReadCustomerPii: isOwner || role === "admin" || role === "cashier",
    canManageParts: isOwner,
    canAdjustStock: isOwner || role === "admin",
    canReadStock: isOwner || role === "admin" || role === "cashier",
    canImportParts: isOwner,
  };
});
