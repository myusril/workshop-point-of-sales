import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { setMechanicActiveAction } from "@/app/(backoffice)/settings/actions";
import { listMechanicsPage } from "@/server/services/mechanics";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { MechanicDialog } from "@/components/settings/mechanic-dialog";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
import { CursorPagination } from "@/components/cursor-pagination";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.settingsMechanics };

const noticeByKey: Record<string, string> = {
  "mechanic-created": messages.settings.notices.mechanicCreated,
  "mechanic-updated": messages.settings.notices.mechanicUpdated,
  "mechanic-deactivated": messages.settings.notices.mechanicDeactivated,
  "mechanic-activated": messages.settings.notices.mechanicActivated,
};

type SearchParams = Promise<{ cursor?: string; notice?: string }>;

export default async function MechanicSettingsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canUseSettings) return <AccessDenied />;

  const params = await searchParams;
  const notice = params.notice ? noticeByKey[params.notice] : undefined;

  if (!context.activeOutlet) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow={messages.settings.eyebrow}
          title={messages.settings.mechanics.title}
          description={messages.settings.mechanics.description}
        />
        <NoOutlet />
      </div>
    );
  }

  const page = await listMechanicsPage(context.actor, context.activeOutlet.id, {
    cursor: params.cursor,
    limit: 50,
  });
  const nextHref = page.nextCursor
    ? `/settings/mechanics?cursor=${encodeURIComponent(page.nextCursor)}`
    : null;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.settings.eyebrow}
        title={messages.settings.mechanics.title}
        description={messages.settings.mechanics.description}
        actions={<MechanicDialog mode="create" showIcon />}
      />

      {notice ? <StatusAlert tone="success">{notice}</StatusAlert> : null}

      {page.data.length === 0 ? (
        <EmptyState
          title={messages.settings.mechanics.emptyTitle}
          description={messages.settings.mechanics.emptyDescription}
          action={<MechanicDialog mode="create" showIcon />}
        />
      ) : (
        <>
          <Table>
            <TableCaption>{messages.settings.mechanics.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.settings.mechanics.table.name}</TableHead>
                <TableHead>{messages.settings.mechanics.table.phone}</TableHead>
                <TableHead>{messages.settings.mechanics.table.status}</TableHead>
                <TableHead className="text-right">
                  {messages.settings.mechanics.table.action}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((mechanic) => (
                <TableRow key={mechanic.id}>
                  <TableCell className="font-medium">{mechanic.name}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {mechanic.phone ?? messages.common.notAvailable}
                  </TableCell>
                  <TableCell>
                    <Badge variant={mechanic.isActive ? "secondary" : "outline"}>
                      {mechanic.isActive
                        ? messages.settings.mechanics.activeBadge
                        : messages.settings.mechanics.inactiveBadge}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-nowrap items-center justify-end gap-1">
                      <MechanicDialog
                        mode="edit"
                        mechanic={mechanic}
                        triggerLabel={messages.common.edit}
                        triggerVariant="ghost"
                        showIcon
                      />
                      <ConfirmActionDialog
                        action={setMechanicActiveAction}
                        hidden={{
                          mechanicId: mechanic.id,
                          isActive: mechanic.isActive ? "false" : "true",
                        }}
                        title={
                          mechanic.isActive
                            ? messages.settings.mechanics.deactivateTitle
                            : messages.settings.mechanics.activateTitle
                        }
                        description={
                          mechanic.isActive
                            ? messages.settings.mechanics.deactivateDescription
                            : messages.settings.mechanics.activateDescription
                        }
                        triggerLabel={
                          mechanic.isActive
                            ? messages.settings.mechanics.deactivate
                            : messages.settings.mechanics.activate
                        }
                        confirmLabel={
                          mechanic.isActive
                            ? messages.settings.mechanics.deactivateConfirm
                            : messages.settings.mechanics.activateConfirm
                        }
                        triggerVariant="ghost"
                        triggerIcon={mechanic.isActive ? "ban" : "power"}
                        confirmVariant={mechanic.isActive ? "destructive" : "default"}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {nextHref ? <CursorPagination nextHref={nextHref} /> : null}
        </>
      )}
    </div>
  );
}
