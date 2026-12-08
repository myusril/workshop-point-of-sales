import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatMoney } from "@/lib/format";
import { messages } from "@/lib/messages";
import { setServiceActiveAction } from "@/app/(backoffice)/settings/actions";
import { listServicesForSettings } from "@/server/services/service-catalogue";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ServiceDialog } from "@/components/settings/service-dialog";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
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
export const metadata: Metadata = { title: messages.pages.settingsServices };

const noticeByKey: Record<string, string> = {
  created: messages.settings.notices.serviceCreated,
  updated: messages.settings.notices.serviceUpdated,
  activated: messages.settings.notices.serviceActivated,
  deactivated: messages.settings.notices.serviceDeactivated,
};

type SearchParams = Promise<{ notice?: string }>;

export default async function ServiceSettingsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canUseSettings) return <AccessDenied />;

  const params = await searchParams;
  const notice = params.notice ? noticeByKey[params.notice] : undefined;
  const services = await listServicesForSettings(context.actor);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={messages.settings.eyebrow}
        title={messages.settings.services.title}
        description={messages.settings.services.description}
        actions={<ServiceDialog mode="create" showIcon />}
      />

      {notice ? <StatusAlert tone="success">{notice}</StatusAlert> : null}

      {services.length === 0 ? (
        <EmptyState
          title={messages.settings.services.emptyTitle}
          description={messages.settings.services.emptyDescription}
          action={<ServiceDialog mode="create" showIcon />}
        />
      ) : (
        <Table>
          <TableCaption>{messages.settings.services.table.caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{messages.settings.services.table.name}</TableHead>
              <TableHead>{messages.settings.services.table.defaultPrice}</TableHead>
              <TableHead>{messages.settings.services.table.sortOrder}</TableHead>
              <TableHead>{messages.settings.services.table.status}</TableHead>
              <TableHead className="text-right">
                {messages.settings.services.table.action}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {services.map((service) => (
              <TableRow key={service.id}>
                <TableCell className="font-medium">{service.name}</TableCell>
                <TableCell className="tabular-nums">{formatMoney(service.defaultPrice)}</TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {service.sortOrder}
                </TableCell>
                <TableCell>
                  <Badge variant={service.isActive ? "secondary" : "outline"}>
                    {service.isActive
                      ? messages.settings.services.activeBadge
                      : messages.settings.services.inactiveBadge}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-nowrap items-center justify-end gap-1">
                    <ServiceDialog
                      mode="edit"
                      service={service}
                      triggerLabel={messages.common.edit}
                      triggerVariant="ghost"
                      showIcon
                    />
                    <ConfirmActionDialog
                      action={setServiceActiveAction}
                      hidden={{
                        serviceId: service.id,
                        isActive: service.isActive ? "false" : "true",
                      }}
                      title={
                        service.isActive
                          ? messages.settings.services.deactivateTitle
                          : messages.settings.services.activateTitle
                      }
                      description={
                        service.isActive
                          ? messages.settings.services.deactivateDescription
                          : messages.settings.services.activateDescription
                      }
                      triggerLabel={
                        service.isActive
                          ? messages.settings.services.deactivate
                          : messages.settings.services.activate
                      }
                      confirmLabel={
                        service.isActive
                          ? messages.settings.services.deactivateConfirm
                          : messages.settings.services.activateConfirm
                      }
                      triggerVariant="ghost"
                      triggerIcon={service.isActive ? "ban" : "power"}
                      confirmVariant={service.isActive ? "destructive" : "default"}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
