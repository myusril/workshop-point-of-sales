import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { formatDateTime } from "@/lib/format";
import { messages } from "@/lib/messages";
import { getSupplier } from "@/server/services/suppliers";
import { ApiError } from "@/server/errors";
import { deactivateSupplierAction } from "@/app/(backoffice)/purchasing/actions";
import { AccessDenied } from "@/components/access-denied";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { SupplierForm } from "@/components/purchasing/supplier-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.supplierDetail };

type Params = Promise<{ supplierId: string }>;
type SearchParams = Promise<{ notice?: string }>;

const noticeByKey: Record<string, string> = {
  created: messages.purchasing.suppliers.detail.noticeCreated,
  updated: messages.purchasing.suppliers.detail.noticeUpdated,
};

export default async function SupplierDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;

  const { supplierId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(supplierId).success) notFound();
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.suppliers.title}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  let supplier;
  try {
    supplier = await getSupplier(context.actor, context.activeOutlet.id, supplierId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const notice = query.notice ? noticeByKey[query.notice] : undefined;

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/purchasing/suppliers">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.purchasing.suppliers.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.purchasing.suppliers.detail.eyebrow}
          title={supplier.name}
          description={context.activeOutlet.name}
          actions={
            <>
              <Badge variant={supplier.isActive ? "secondary" : "outline"}>
                {supplier.isActive ? messages.common.active : messages.common.inactive}
              </Badge>
              {supplier.isActive ? (
                <ConfirmActionDialog
                  action={deactivateSupplierAction}
                  hidden={{ supplierId: supplier.id }}
                  title={messages.purchasing.suppliers.detail.deactivateTitle}
                  description={messages.purchasing.suppliers.detail.deactivateDescription}
                  triggerLabel={messages.purchasing.suppliers.detail.deactivate}
                  confirmLabel={messages.purchasing.suppliers.detail.deactivateConfirm}
                />
              ) : null}
            </>
          }
        />
      </div>

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}
      {!supplier.isActive ? (
        <Alert variant="warning">{messages.purchasing.suppliers.detail.inactiveNotice}</Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.suppliers.title}</CardTitle>
            <CardDescription>
              {messages.purchasing.suppliers.detail.createdAt}: {formatDateTime(supplier.createdAt)}
              <br />
              {messages.purchasing.suppliers.detail.updatedAt}: {formatDateTime(supplier.updatedAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="flex items-start gap-2">
              <UserRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="block text-xs text-muted-foreground">
                  {messages.purchasing.suppliers.form.contactName}
                </span>
                {supplier.contactName ?? messages.common.notAvailable}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="block text-xs text-muted-foreground">
                  {messages.purchasing.suppliers.form.phone}
                </span>
                <span className="tabular-nums">
                  {supplier.phone ?? messages.common.notAvailable}
                </span>
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="block text-xs text-muted-foreground">
                  {messages.purchasing.suppliers.form.email}
                </span>
                {supplier.email ?? messages.common.notAvailable}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="block text-xs text-muted-foreground">
                  {messages.purchasing.suppliers.form.address}
                </span>
                {supplier.address ?? messages.common.notAvailable}
              </span>
            </p>
            {supplier.notes ? (
              <div className="rounded-lg border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {messages.purchasing.suppliers.form.notes}
                </p>
                <p className="whitespace-pre-line">{supplier.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{messages.purchasing.suppliers.form.editTitle}</CardTitle>
            <CardDescription>{messages.purchasing.suppliers.form.editDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <SupplierForm
              mode="edit"
              supplier={supplier}
              cancelHref={`/purchasing/suppliers/${supplier.id}`}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
