import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionActor } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const actor = await getSessionActor(await headers());
  redirect(actor ? "/dashboard" : "/login");
}
