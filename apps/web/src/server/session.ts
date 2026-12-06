import { eq } from "drizzle-orm";
import type { Actor } from "@workshop/domain";
import { getAuth } from "./auth";
import { getDb } from "./db/index";
import { outletMemberships } from "./db/schema";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
};

function readIsOwner(user: object): boolean {
  return "isOwner" in user && user.isOwner === true;
}

export type SessionActor = Actor & {
  user: SessionUser;
  sessionId: string;
};

/** Resolve the session from request headers; returns null when unauthenticated. */
export async function getSessionActor(headers: Headers): Promise<SessionActor | null> {
  const auth = getAuth();
  const result = await auth.api.getSession({ headers });
  if (!result) return null;

  const db = getDb();
  const memberships = await db
    .select({ outletId: outletMemberships.outletId, role: outletMemberships.role })
    .from(outletMemberships)
    .where(eq(outletMemberships.userId, result.user.id));

  return {
    userId: result.user.id,
    isOwner: readIsOwner(result.user),
    memberships: memberships.map((membership) => ({
      outletId: membership.outletId,
      role: membership.role as Actor["memberships"][number]["role"],
    })),
    user: {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      isOwner: readIsOwner(result.user),
    },
    sessionId: result.session.id,
  };
}
