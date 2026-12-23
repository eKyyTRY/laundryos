import { ArrowLeft, ClipboardCheck, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ActiveStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/auth/guards";
import { listActiveServices } from "@/services/service-catalog.service";
import { listQcTemplates } from "@/services/quality-control.service";

export const metadata: Metadata = {
  title: "Template QC",
};

export default async function QcTemplatesPage() {
  const context = await requirePagePermission("qc.view");
  const [templates, services] = await Promise.all([
    listQcTemplates(context),
    listActiveServices(context),
  ]);
  const canManage = context.permissions.has("settings.manage");
  const serviceName = new Map(
    services.map((service) => [service.id, service.name]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Template QC"
        description="Checklist pemeriksaan yang disalin menjadi snapshot saat QC dimulai."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/quality-control">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href="/quality-control/templates/new">
                  <Plus aria-hidden="true" />
                  Tambah template
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {templates.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada template QC"
          description="Tambahkan template checklist agar pemeriksaan QC dapat dilakukan."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {templates.map((template) => (
            <Card key={template.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{template.name}</CardTitle>
                  <ActiveStatusBadge active={template.is_active} />
                </div>
                <CardDescription>
                  {template.service_id
                    ? `Khusus layanan: ${serviceName.get(template.service_id) ?? "Layanan tidak aktif"}`
                    : "Berlaku untuk semua layanan"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ol className="space-y-2 text-sm">
                  {template.items.map((item, index) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-subtle/40 px-3 py-2"
                    >
                      <span>
                        {index + 1}. {item.label}
                      </span>
                      <Badge variant={item.is_required ? "outline" : "secondary"}>
                        {item.is_required ? "Wajib" : "Opsional"}
                      </Badge>
                    </li>
                  ))}
                </ol>
                {canManage ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/quality-control/templates/${template.id}`}>
                      Edit template
                    </Link>
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
