import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { QcTemplateForm } from "@/features/quality-control/components/qc-template-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getQcTemplate } from "@/services/quality-control.service";
import { listActiveServices } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Edit template QC",
};

type EditQcTemplatePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditQcTemplatePage({
  params,
}: EditQcTemplatePageProps) {
  const { id } = await params;
  const context = await requirePagePermission("settings.manage");
  const [template, services] = await Promise.all([
    getQcTemplate(id, context).catch((error) => handlePageNotFound(error)),
    listActiveServices(context),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit template QC"
        description={`Perbarui checklist template ${template.name}. Perubahan tidak mengubah pemeriksaan yang sudah tersimpan.`}
        actions={
          <Button asChild variant="outline">
            <Link href="/quality-control/templates">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardContent>
          <QcTemplateForm
            hiddenFields={{ id: template.id }}
            services={services.map((service) => ({
              id: service.id,
              name: service.name,
            }))}
            defaultValues={{
              name: template.name,
              service_id: template.service_id ?? "",
              is_active: template.is_active,
              items: template.items.map((item) => ({
                label: item.label,
                is_required: item.is_required,
              })),
            }}
            submitLabel="Simpan perubahan"
          />
        </CardContent>
      </Card>
    </div>
  );
}
