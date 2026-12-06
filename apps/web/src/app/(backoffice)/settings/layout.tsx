import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { AccessDenied } from "@/components/access-denied";
import { SettingsNav } from "@/components/settings/settings-nav";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canUseSettings) return <AccessDenied />;

  return (
    <div className="space-y-6">
      <SettingsNav />
      {children}
    </div>
  );
}
