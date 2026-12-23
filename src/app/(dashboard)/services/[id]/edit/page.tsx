import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { updateServiceAction } from "@/features/services/actions";
import { ServiceForm } from "@/features/services/components/service-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getService } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Edit layanan",
};

type EditServicePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditServicePage({
  params,
}: EditServicePageProps) {
  const { id } = await params;
  const context = await requirePagePermission("services.manage");
  const service = await getService(id, context).catch((error) =>
    handlePageNotFound(error),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit layanan"
        description={`Perbarui data dan harga layanan ${service.name}.`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/services/${service.id}`}>
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardContent>
          <ServiceForm
            action={updateServiceAction}
            hiddenFields={{ id: service.id }}
            showReason
            defaultValues={{
              name: service.name,
              description: service.description ?? "",
              category: service.category ?? "",
              pricing_type: service.pricing_type,
              current_price: String(service.current_price),
              minimum_quantity: String(service.minimum_quantity),
              estimated_duration_hours: String(
                service.estimated_duration_hours,
              ),
              reason: "",
            }}
            submitLabel="Simpan perubahan"
          />
        </CardContent>
      </Card>
    </div>
  );
}
