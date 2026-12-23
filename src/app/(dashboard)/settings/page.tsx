import { Info, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LogoForm } from "@/features/settings/components/logo-form";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  getBusinessLogoUrl,
  getSettings,
} from "@/services/settings.service";
import { listQcTemplates } from "@/services/quality-control.service";

export const metadata: Metadata = {
  title: "Pengaturan",
};

export default async function SettingsPage() {
  const context = await requirePagePermission("settings.view");
  const canManage = context.permissions.has("settings.manage");
  const settings = await getSettings();
  const templates =
    canManage && context.permissions.has("qc.view")
      ? await listQcTemplates(context)
      : [];
  const logoUrl = getBusinessLogoUrl(settings.business.logoPath);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        description="Identitas bisnis, format pesanan, nota, template QC, dan preferensi operasional."
      />

      {canManage ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Pengaturan bisnis</CardTitle>
              <CardDescription>
                Perubahan hanya dapat dilakukan OWNER dan tercatat di audit log.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsForm
                settings={settings}
                templates={templates.map((template) => ({
                  id: template.id,
                  name: template.name,
                  is_active: template.is_active,
                }))}
              />
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Logo bisnis</CardTitle>
                <CardDescription>
                  Disimpan di penyimpanan aset bisnis.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <LogoForm logoUrl={logoUrl} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Preferensi tetap</CardTitle>
                <CardDescription>
                  Dikunci untuk MVP agar konsisten dengan aturan bisnis.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Zona waktu</dt>
                    <dd className="text-right font-medium">
                      {settings.locale.timezone}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Mata uang</dt>
                    <dd className="text-right font-medium">
                      {settings.locale.currency}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Pembulatan harga</dt>
                    <dd className="text-right font-medium">
                      {settings.pricing.rounding}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">
                      Stok negatif diizinkan
                    </dt>
                    <dd className="text-right font-medium">
                      {settings.inventory.allowNegativeStock ? "Ya" : "Tidak"}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">AI assistant</dt>
                    <dd className="text-right font-medium">
                      {settings.aiAssistantEnabled ? "Aktif" : "Nonaktif"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
                  <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    Kebijakan stok negatif dikelola melalui{" "}
                    <Link
                      href="/inventory/alerts"
                      className="text-primary hover:underline"
                    >
                      halaman peringatan inventaris
                    </Link>
                    .
                  </span>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock aria-hidden="true" className="size-4" />
              Hanya dapat dilihat
            </CardTitle>
            <CardDescription>
              Perubahan pengaturan bisnis hanya dapat dilakukan OWNER.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Nama bisnis</dt>
                <dd>{settings.business.name}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Format nomor pesanan</dt>
                <dd className="font-mono">{settings.order.numberFormat}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Jatuh tempo default</dt>
                <dd>{settings.order.defaultDueHours} jam</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Format nota</dt>
                <dd>
                  {settings.receipt.paper} · footer “{settings.receipt.footer}”
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
