import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createCustomerAction } from "@/features/customers/actions";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { requirePagePermission } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Tambah pelanggan",
};

export default async function NewCustomerPage() {
  await requirePagePermission("customers.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah pelanggan"
        description="Isi data pelanggan walk-in. Nama wajib diisi, data lain opsional."
        actions={
          <Button asChild variant="outline">
            <Link href="/customers">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardContent>
          <CustomerForm
            action={createCustomerAction}
            defaultValues={{
              name: "",
              phone: "",
              address: "",
              notes: "",
            }}
            submitLabel="Simpan pelanggan"
          />
        </CardContent>
      </Card>
    </div>
  );
}
