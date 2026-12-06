import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import type { OutletRole } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDate } from "@/lib/format";
import { messages } from "@/lib/messages";
import { revokeStaffAction } from "@/app/(backoffice)/settings/actions";
import { listMembershipsPage } from "@/server/services/outlets";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { StaffDialog } from "@/components/settings/staff-dialog";
import { StaffRoleForm } from "@/components/settings/staff-role-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
export const metadata: Metadata = { title: messages.pages.settingsStaff };

const noticeByKey: Record<string, string> = {
  "staff-created": messages.settings.notices.staffCreated,
  "staff-updated": messages.settings.notices.staffUpdated,
  "staff-revoked": messages.settings.notices.staffRevoked,
};

type SearchParams = Promise<{ cursor?: string; notice?: string }>;

const allRoles: OutletRole[] = ["admin", "cashier", "mechanic"];
const nonAdminRoles: OutletRole[] = ["cashier", "mechanic"];

export default async function StaffSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canUseSettings) return <AccessDenied />;

  const params = await searchParams;
  const notice = params.notice ? noticeByKey[params.notice] : undefined;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.settings.eyebrow}
          title={messages.settings.staff.title}
          description={messages.settings.staff.description}
        />
        <NoOutlet />
      </div>
    );
  }

  const page = await listMembershipsPage(context.actor, context.activeOutlet.id, {
    cursor: params.cursor,
    limit: 50,
  });
  const addRoles = context.isOwner ? allRoles : nonAdminRoles;
  const nextHref = page.nextCursor
    ? `/settings/staff?cursor=${encodeURIComponent(page.nextCursor)}`
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={messages.settings.eyebrow}
        title={messages.settings.staff.title}
        description={messages.settings.staff.description}
        actions={<StaffDialog roles={addRoles} />}
      />

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}

      {page.data.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title={messages.settings.staff.emptyTitle}
          description={messages.settings.staff.emptyDescription}
          action={<StaffDialog roles={addRoles} />}
        />
      ) : (
        <>
          <Table>
            <TableCaption>{messages.settings.staff.table.caption}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{messages.settings.staff.table.name}</TableHead>
                <TableHead>{messages.settings.staff.table.email}</TableHead>
                <TableHead>{messages.settings.staff.table.role}</TableHead>
                <TableHead>{messages.settings.staff.table.createdAt}</TableHead>
                <TableHead className="text-right">{messages.settings.staff.table.action}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.data.map((membership) => {
                const isSelf = membership.userId === context.actor.userId;
                const canManage = !isSelf && (context.isOwner || membership.role !== "admin");
                const rowRoles = context.isOwner ? allRoles : nonAdminRoles;
                return (
                  <TableRow key={membership.id}>
                    <TableCell className="font-medium">{membership.user.name}</TableCell>
                    <TableCell className="text-muted-foreground">{membership.user.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{messages.roles[membership.role]}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                      {formatDate(membership.createdAt)}
                    </TableCell>
                    <TableCell>
                      {canManage ? (
                        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-start sm:justify-end">
                          <StaffRoleForm membership={membership} roles={rowRoles} />
                          <ConfirmActionDialog
                            action={revokeStaffAction}
                            hidden={{ membershipId: membership.id }}
                            title={messages.settings.staff.revokeTitle}
                            description={`${membership.user.name} · ${membership.user.email}`}
                            triggerLabel={messages.settings.staff.revoke}
                            confirmLabel={messages.settings.staff.revokeConfirm}
                            triggerVariant="ghost"
                          />
                        </div>
                      ) : (
                        <p className="text-right text-xs text-muted-foreground">
                          {isSelf
                            ? messages.settings.staff.selfNotice
                            : messages.settings.staff.adminTargetNotice}
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {nextHref ? (
            <div className="flex justify-end">
              <Button asChild variant="outline">
                <Link href={nextHref}>{messages.common.loadMore}</Link>
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
