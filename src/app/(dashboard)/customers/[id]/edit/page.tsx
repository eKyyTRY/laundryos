import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { updateCustomerAction } from "@/features/customers/actions";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getCustomer } from "@/services/customer.service";

export const metadata: Metadata = {
  title: "Edit pelanggan",
};

type EditCustomerPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditCustomerPage({
  params,
}: EditCustomerPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("customers.manage");
  const customer = await getCustomer(id, context).catch((error) =>
    handlePageNotFound(error),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit pelanggan"
        description={`Perbarui data pelanggan ${customer.name}.`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/customers/${customer.id}`}>
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardContent>
          <CustomerForm
            action={updateCustomerAction}
            hiddenFields={{ id: customer.id }}
            defaultValues={{
              name: customer.name,
              phone: customer.phone ?? "",
              address: customer.address ?? "",
              notes: customer.notes ?? "",
            }}
            submitLabel="Simpan perubahan"
          />
        </CardContent>
      </Card>
    </div>
  );
}
