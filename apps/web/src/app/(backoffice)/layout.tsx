import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatToday } from "@/lib/display";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const sidebarState = (await cookies()).get("sidebar_state")?.value;

  return (
    <AppShell
      user={{ name: context.user.name, email: context.user.email }}
      roleLabel={context.roleLabel}
      role={context.role}
      isOwner={context.isOwner}
      outlets={context.outlets}
      activeOutlet={context.activeOutlet}
      demoMode={process.env.NEXT_PUBLIC_DEMO_MODE === "true"}
      defaultSidebarOpen={sidebarState !== "false"}
      todayLabel={formatToday()}
    >
      {children}
    </AppShell>
  );
}
