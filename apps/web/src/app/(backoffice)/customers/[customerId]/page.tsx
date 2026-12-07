import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Car, Mail, MapPin, Phone, Users } from "lucide-react";
import { uuidSchema } from "@workshop/contracts";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { formatNumber } from "@/lib/format";
import { getCustomer } from "@/server/services/customers";
import { listCustomerVehiclesPage } from "@/server/services/vehicles";
import { ApiError } from "@/server/errors";
import { CustomerDialog } from "@/components/customers/customer-dialog";
import { VehicleDialog } from "@/components/customers/vehicle-dialog";
import { VehicleHistoryLink } from "@/components/transactions/vehicle-history-link";
import { EmptyState } from "@/components/empty-state";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
export const metadata: Metadata = { title: messages.pages.customerDetail };

const noticeByKey: Record<string, string> = {
  created: messages.customers.detail.noticeCreated,
  updated: messages.customers.detail.noticeUpdated,
  "vehicle-created": messages.customers.detail.noticeVehicleCreated,
  "vehicle-updated": messages.customers.detail.noticeVehicleUpdated,
};

type Params = Promise<{ customerId: string }>;
type SearchParams = Promise<{ notice?: string; vehicleCursor?: string }>;

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");

  const { customerId } = await params;
  const query = await searchParams;
  if (!uuidSchema.safeParse(customerId).success) notFound();
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader title={messages.customers.title} description={messages.customers.subtitle} />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  let customer;
  try {
    customer = await getCustomer(context.actor, context.activeOutlet.id, customerId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const fullCustomer = "phone" in customer ? customer : null;
  const vehicles = await listCustomerVehiclesPage(
    context.actor,
    context.activeOutlet.id,
    customer.id,
    {
      cursor: query.vehicleCursor,
      limit: 50,
    },
  );
  const notice = query.notice ? noticeByKey[query.notice] : undefined;
  const canWrite = context.canWriteCustomers;
  const canViewHistory =
    context.role === "owner" || context.role === "admin" || context.role === "cashier";

  const nextVehiclesHref = vehicles.nextCursor
    ? `/customers/${customer.id}?vehicleCursor=${encodeURIComponent(vehicles.nextCursor)}`
    : null;

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/customers">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.customers.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.customers.detail.eyebrow}
          title={customer.name}
          description={context.activeOutlet.name}
          actions={
            canWrite ? (
              <CustomerDialog
                mode="edit"
                customer={fullCustomer ?? undefined}
                triggerLabel={messages.customers.detail.editCustomer}
                triggerVariant="outline"
              />
            ) : null
          }
        />
      </div>

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>{messages.customers.detail.contactTitle}</CardTitle>
            <CardDescription>{messages.customers.detail.contactDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            {fullCustomer ? (
              <dl className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {messages.customers.detail.phone}
                    </dt>
                    <dd className="tabular-nums">{fullCustomer.phone}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {messages.customers.detail.email}
                    </dt>
                    <dd className="break-words">
                      {fullCustomer.email ?? messages.customers.detail.noContact}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {messages.customers.detail.address}
                    </dt>
                    <dd className="break-words">
                      {fullCustomer.address ?? messages.customers.detail.noContact}
                    </dd>
                  </div>
                </div>
              </dl>
            ) : (
              <Alert variant="info">{messages.customers.detail.restrictedContact}</Alert>
            )}
          </CardContent>
        </Card>

        <section className="space-y-3 lg:col-span-2" aria-labelledby="vehicles-heading">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="vehicles-heading" className="text-base font-semibold tracking-tight">
                {messages.customers.detail.vehiclesTitle}
              </h2>
              <p className="text-sm text-muted-foreground">
                {messages.customers.detail.vehiclesDescription}
              </p>
            </div>
            {canWrite ? <VehicleDialog mode="create" customerId={customer.id} showIcon /> : null}
          </div>

          {vehicles.data.length === 0 ? (
            <EmptyState
              icon={Car}
              title={messages.customers.detail.noVehiclesTitle}
              description={
                canWrite
                  ? messages.customers.detail.noVehiclesDescription
                  : messages.customers.detail.noVehiclesReadOnly
              }
              action={
                canWrite ? (
                  <VehicleDialog mode="create" customerId={customer.id} showIcon />
                ) : undefined
              }
            />
          ) : (
            <>
              <Table>
                <TableCaption>{messages.customers.detail.vehicleCaption}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{messages.customers.detail.plate}</TableHead>
                    <TableHead>{messages.customers.detail.makeModel}</TableHead>
                    <TableHead>{messages.customers.detail.year}</TableHead>
                    <TableHead>{messages.customers.detail.color}</TableHead>
                    <TableHead className="text-right">
                      {messages.customers.detail.odometer}
                    </TableHead>
                    {canWrite || canViewHistory ? (
                      <TableHead className="text-right">
                        {messages.customers.detail.action}
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.data.map((vehicle) => {
                    const makeModel = [vehicle.make, vehicle.model].filter(Boolean).join(" / ");
                    return (
                      <TableRow key={vehicle.id}>
                        <TableCell className="font-medium tabular-nums">
                          {vehicle.plateNumber}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {makeModel || messages.common.notAvailable}
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {vehicle.modelYear ?? messages.common.notAvailable}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {vehicle.color ?? messages.common.notAvailable}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {vehicle.lastOdometer === null
                            ? messages.common.notAvailable
                            : `${formatNumber(vehicle.lastOdometer)} ${messages.customers.detail.odometerUnit}`}
                        </TableCell>
                        {canWrite || canViewHistory ? (
                          <TableCell className="text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {canViewHistory ? (
                                <VehicleHistoryLink
                                  vehicleId={vehicle.id}
                                  plate={vehicle.plateNumber}
                                />
                              ) : null}
                              {canWrite ? (
                                <VehicleDialog
                                  mode="edit"
                                  customerId={customer.id}
                                  vehicle={vehicle}
                                  triggerLabel={messages.common.edit}
                                  triggerVariant="outline"
                                />
                              ) : null}
                            </div>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {nextVehiclesHref ? (
                <div className="flex justify-end">
                  <Button asChild variant="outline">
                    <Link href={nextVehiclesHref}>{messages.common.loadMore}</Link>
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      {canWrite ? null : (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Users className="size-3.5" aria-hidden />
          {messages.customers.readOnlyNotice}
        </p>
      )}
    </div>
  );
}
