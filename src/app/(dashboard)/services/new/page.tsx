import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createServiceAction } from "@/features/services/actions";
import { ServiceForm } from "@/features/services/components/service-form";
import { requirePagePermission } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Tambah layanan",
};

export default async function NewServicePage() {
  await requirePagePermission("services.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah layanan"
        description="Tentukan tipe harga, tarif aktif, minimum quantity, dan estimasi pengerjaan."
        actions={
          <Button asChild variant="outline">
            <Link href="/services">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardContent>
          <ServiceForm
            action={createServiceAction}
            defaultValues={{
              name: "",
              description: "",
              category: "",
              pricing_type: "PER_KG",
              current_price: "0",
              minimum_quantity: "0",
              estimated_duration_hours: "48",
              reason: "",
            }}
            submitLabel="Simpan layanan"
          />
        </CardContent>
      </Card>
    </div>
  );
}
