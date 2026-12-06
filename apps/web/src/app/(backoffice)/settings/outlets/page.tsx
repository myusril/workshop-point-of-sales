import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Building2 } from "lucide-react";
import type { OutletDetail } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatTaxRate } from "@/lib/display";
import { messages } from "@/lib/messages";
import { deactivateOutletAction } from "@/app/(backoffice)/settings/actions";
import { listAccessibleOutlets, getOutlet } from "@/server/services/outlets";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { OutletDialog } from "@/components/settings/outlet-dialog";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
export const metadata: Metadata = { title: messages.pages.settingsOutlets };

const noticeByKey: Record<string, string> = {
  created: messages.settings.notices.created,
  updated: messages.settings.notices.updated,
  deactivated: messages.settings.notices.deactivated,
};

type SearchParams = Promise<{ notice?: string }>;

export default async function OutletSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!context.canUseSettings) return <AccessDenied />;

  const params = await searchParams;
  const notice = params.notice ? noticeByKey[params.notice] : undefined;

  if (!context.isOwner) {
    if (!context.activeOutlet) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={messages.settings.eyebrow}
            title={messages.settings.outlets.title}
            description={messages.settings.outlets.description}
          />
          <NoOutlet />
        </div>
      );
    }
    const outlet = await getOutlet(context.actor, context.activeOutlet.id);
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.settings.eyebrow}
          title={messages.settings.outlets.title}
          description={messages.settings.outlets.description}
        />
        {notice ? (
          <Alert variant="success" role="status">
            {notice}
          </Alert>
        ) : null}
        <Alert variant="info" title={messages.settings.adminReadOnlyTitle}>
          {messages.settings.adminReadOnlyDescription}
        </Alert>
        <OutletReadOnlyCard outlet={outlet} />
      </div>
    );
  }

  const outlets = await listAccessibleOutlets(context.actor);
  const details = await Promise.all(outlets.map((outlet) => getOutlet(context.actor, outlet.id)));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={messages.settings.eyebrow}
        title={messages.settings.outlets.title}
        description={messages.settings.outlets.description}
        actions={<OutletDialog mode="create" showIcon />}
      />

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}

      {details.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={messages.settings.outlets.emptyTitle}
          description={messages.settings.outlets.emptyDescription}
          action={<OutletDialog mode="create" showIcon />}
        />
      ) : (
        <Table>
          <TableCaption>{messages.settings.outlets.table.caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{messages.settings.outlets.table.name}</TableHead>
              <TableHead>{messages.settings.outlets.table.code}</TableHead>
              <TableHead>{messages.settings.outlets.table.tax}</TableHead>
              <TableHead>{messages.settings.outlets.table.status}</TableHead>
              <TableHead className="text-right">{messages.settings.outlets.table.action}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {details.map((outlet) => (
              <TableRow key={outlet.id}>
                <TableCell className="font-medium">{outlet.name}</TableCell>
                <TableCell className="tabular-nums text-muted-foreground">{outlet.code}</TableCell>
                <TableCell className="tabular-nums">
                  {formatTaxRate(outlet.taxRate)}% ·{" "}
                  {outlet.taxInclusive
                    ? messages.dashboard.taxInclusive
                    : messages.dashboard.taxExclusive}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">
                    {outlet.isActive
                      ? messages.settings.outlets.activeBadge
                      : messages.dashboard.inactive}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <OutletDialog
                      mode="edit"
                      outlet={outlet}
                      triggerLabel={messages.common.edit}
                      triggerVariant="outline"
                    />
                    <ConfirmActionDialog
                      action={deactivateOutletAction}
                      hidden={{ outletId: outlet.id }}
                      title={messages.settings.outlets.deactivateTitle}
                      description={`${outlet.name} (${outlet.code})`}
                      triggerLabel={messages.settings.outlets.deactivate}
                      confirmLabel={messages.settings.outlets.deactivateConfirm}
                      triggerVariant="ghost"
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

function OutletReadOnlyCard({ outlet }: { outlet: OutletDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{messages.settings.outlets.adminView}</CardTitle>
        <CardDescription>{outlet.name}</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.settings.outlets.name}
            </dt>
            <dd className="mt-1 text-sm font-medium">{outlet.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.settings.outlets.code}
            </dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">{outlet.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.settings.outlets.taxRate}
            </dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">
              {formatTaxRate(outlet.taxRate)}% ·{" "}
              {outlet.taxInclusive
                ? messages.dashboard.taxInclusive
                : messages.dashboard.taxExclusive}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.dashboard.status}
            </dt>
            <dd className="mt-1 text-sm font-medium">
              {outlet.isActive ? messages.dashboard.active : messages.dashboard.inactive}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.settings.outlets.receiptHeader}
            </dt>
            <dd className="mt-1 whitespace-pre-line text-sm">
              {outlet.receiptHeader ?? messages.common.notAvailable}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-muted-foreground">
              {messages.settings.outlets.receiptFooter}
            </dt>
            <dd className="mt-1 whitespace-pre-line text-sm">
              {outlet.receiptFooter ?? messages.common.notAvailable}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">
          {messages.settings.outlets.readOnlyFieldHint}
        </p>
      </CardContent>
    </Card>
  );
}
