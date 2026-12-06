"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { canAccessOutlet } from "@workshop/domain";
import { ACTIVE_OUTLET_COOKIE } from "@/lib/constants";
import { getSessionActor } from "@/server/session";

export async function selectOutlet(formData: FormData): Promise<void> {
  const actor = await getSessionActor(await headers());
  if (!actor) redirect("/login");

  const outletId = String(formData.get("outletId") ?? "");
  if (!outletId || !canAccessOutlet(actor, outletId)) {
    redirect("/dashboard");
  }

  const store = await cookies();
  store.set(ACTIVE_OUTLET_COOKIE, outletId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/dashboard");
}
