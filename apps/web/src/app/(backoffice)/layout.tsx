import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  return (
    <AppShell
      user={{ name: context.user.name, email: context.user.email }}
      roleLabel={context.roleLabel}
      role={context.role}
      isOwner={context.isOwner}
      outlets={context.outlets}
      activeOutlet={context.activeOutlet}
      demoMode={process.env.NEXT_PUBLIC_DEMO_MODE === "true"}
    >
      {children}
    </AppShell>
  );
}
