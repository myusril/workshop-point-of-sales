import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { AccessDenied } from "@/components/access-denied";
import { ImportWizard } from "@/components/import/import-wizard";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.import };

export default async function ImportPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canImportMasterData) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.import.eyebrow}
          title={messages.import.title}
          description={messages.import.subtitle}
        />
        <NoOutlet description={messages.import.noOutletDescription} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={messages.import.eyebrow}
        title={messages.import.title}
        description={messages.import.subtitle}
      />
      <ImportWizard
        outletId={context.activeOutlet.id}
        outletName={context.activeOutlet.name}
        isOwner={context.isOwner}
      />
    </div>
  );
}
