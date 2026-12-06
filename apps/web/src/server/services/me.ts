import type { MeResponse } from "@workshop/contracts";
import type { SessionActor } from "../session";
import { listAccessibleOutlets } from "./outlets";

export async function getMe(actor: SessionActor): Promise<MeResponse["data"]> {
  const outlets = await listAccessibleOutlets(actor);
  return {
    user: {
      id: actor.user.id,
      name: actor.user.name,
      email: actor.user.email,
      isOwner: actor.user.isOwner,
    },
    outlets,
  };
}
