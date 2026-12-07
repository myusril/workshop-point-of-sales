import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { listPartsPage } from "@/server/services/parts";
import { listSuppliersPage } from "@/server/services/suppliers";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import {
  PurchaseOrderForm,
  type PartOption,
  type SupplierOption,
} from "@/components/purchasing/purchase-order-form";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.purchaseOrderNew };

export default async function NewPurchaseOrderPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.orders.newOrder}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

  const [suppliers, parts] = await Promise.all([
    listSuppliersPage(context.actor, context.activeOutlet.id, { status: "active", limit: 100 }),
    listPartsPage(context.actor, { limit: 100, includeInactive: false }),
  ]);

  const supplierOptions: SupplierOption[] = suppliers.data.map((supplier) => ({
    id: supplier.id,
    name: supplier.name,
  }));
  const partOptions: PartOption[] = parts.data.map((part) => ({
    id: part.id,
    sku: part.sku,
    name: part.name,
    unit: part.unit,
    costPrice: "costPrice" in part ? part.costPrice : "0.00",
  }));

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/purchasing/purchase-orders">
            <ArrowLeft className="size-4" aria-hidden />
            {messages.purchasing.orders.detail.backToList}
          </Link>
        </Button>
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.orders.form.title}
          description={messages.purchasing.orders.form.description}
        />
      </div>

      <PurchaseOrderForm suppliers={supplierOptions} parts={partOptions} />
    </div>
  );
}
