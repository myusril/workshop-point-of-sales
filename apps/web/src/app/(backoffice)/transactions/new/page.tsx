import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { ArrowLeft } from "lucide-react";
import { canManageServiceCatalogue, canOverrideTransactionValues } from "@workshop/domain";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { listCustomersPage } from "@/server/services/customers";
import { listMechanicsPage } from "@/server/services/mechanics";
import { listActiveServices } from "@/server/services/service-catalogue";
import { listStockPage } from "@/server/services/stock";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { TransactionForm } from "@/components/transactions/transaction-form";
import type { CustomerOption } from "@/app/(backoffice)/transactions/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.transactionNew };

const financialRoles: Record<string, true> = { owner: true, admin: true, cashier: true };

export default async function NewTransactionPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!financialRoles[context.role]) return <AccessDenied />;

  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.transactions.create.eyebrow}
          title={messages.transactions.create.title}
          description={messages.transactions.create.subtitle}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const outletId = context.activeOutlet.id;
  const [customers, parts, mechanics, services] = await Promise.all([
    listCustomersPage(context.actor, outletId, { limit: 50 }),
    listStockPage(context.actor, outletId, { limit: 100 }),
    listMechanicsPage(context.actor, outletId, { limit: 100, isActive: true }),
    listActiveServices(context.actor, outletId),
  ]);

  const initialCustomers: CustomerOption[] = customers.data.map((customer) => ({
    id: customer.id,
    name: customer.name,
    phone: "phone" in customer ? customer.phone : "",
  }));

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/transactions">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.transactions.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.transactions.create.eyebrow}
          title={messages.transactions.create.title}
          description={messages.transactions.create.subtitle}
        />
      </div>

      <TransactionForm
        initialCustomers={initialCustomers}
        initialParts={parts.data}
        initialServices={services}
        mechanics={mechanics.data}
        canOverride={canOverrideTransactionValues(context.actor, outletId)}
        canManageServices={canManageServiceCatalogue(context.actor)}
        idempotencyKey={randomUUID()}
      />
    </div>
  );
}
