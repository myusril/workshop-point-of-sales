import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getBackofficeContext } from "@/lib/backoffice-context";
import { messages } from "@/lib/messages";
import { AccessDenied } from "@/components/access-denied";
import { NoOutlet } from "@/components/no-outlet";
import { PageHeader } from "@/components/page-header";
import { SupplierForm } from "@/components/purchasing/supplier-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: messages.pages.supplierNew };

export default async function NewSupplierPage() {
  const context = await getBackofficeContext();
  if (!context) redirect("/login");
  if (!(context.isOwner || context.role === "admin")) return <AccessDenied />;
  if (!context.activeOutlet) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.suppliers.newSupplier}
        />
        <NoOutlet description={messages.errors.outletMissing} />
      </div>
    );
  }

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
          eyebrow={messages.purchasing.eyebrow}
          title={messages.purchasing.suppliers.form.createTitle}
          description={messages.purchasing.suppliers.form.createDescription}
        />
      </div>

      <Card>
        <CardContent className="pt-5 sm:pt-6">
          <SupplierForm mode="create" cancelHref="/purchasing/suppliers" />
        </CardContent>
      </Card>
    </div>
  );
}
