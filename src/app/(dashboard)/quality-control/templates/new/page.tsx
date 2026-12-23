import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { QcTemplateForm } from "@/features/quality-control/components/qc-template-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { listActiveServices } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Tambah template QC",
};

export default async function NewQcTemplatePage() {
  const context = await requirePagePermission("settings.manage");
  const services = await listActiveServices(context);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah template QC"
        description="Susun checklist pemeriksaan. Item wajib harus lulus agar QC dinyatakan lulus."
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
            services={services.map((service) => ({
              id: service.id,
              name: service.name,
            }))}
            defaultValues={{
              name: "",
              service_id: "",
              is_active: true,
              items: [{ label: "", is_required: true }],
            }}
            submitLabel="Simpan template"
          />
        </CardContent>
      </Card>
    </div>
  );
}
