import { meResponseSchema } from "@workshop/contracts";
import { apiFailure, ok, requireActor } from "@/server/http";
import { getMe } from "@/server/services/me";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const data = await getMe(actor);
    return ok(meResponseSchema.shape.data.parse(data));
  } catch (error) {
    return apiFailure(error);
  }
}
