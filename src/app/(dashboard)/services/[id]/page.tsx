import { ArrowLeft, History, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import {
  ActiveStatusBadge,
  PricingTypeBadge,
} from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { setServiceStatusAction } from "@/features/services/actions";
import { ActionForm } from "@/features/shared/components/action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { PRICING_TYPE_LABELS } from "@/lib/domain/constants";
import { formatCurrency, formatDateTime } from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import {
  getService,
  getServicePriceHistory,
} from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Detail layanan",
};

type ServiceDetailPageProps = {
  params: Promise<{ id: string }>;
};

function pricingUnitLabel(pricingType: string): string {
  if (pricingType === "PER_KG") return "/kg";
  if (pricingType === "PER_ITEM") return "/pcs";
  return "";
}

export default async function ServiceDetailPage({
  params,
}: ServiceDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("services.view");
  const canManage = context.permissions.has("services.manage");

  const [service, history] = await Promise.all([
    getService(id, context).catch((error) => handlePageNotFound(error)),
    getServicePriceHistory(id, { limit: "10" }, context).catch((error) =>
      handlePageNotFound(error),
    ),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={service.name}
        description={
          service.description ??
          "Detail layanan, harga aktif, dan riwayat perubahan harga."
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/services">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href={`/services/${service.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit layanan
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi layanan</CardTitle>
            <CardDescription>
              Perubahan harga tidak mengubah harga pada pesanan lama.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <ActiveStatusBadge active={service.is_active} />
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Kategori</dt>
                <dd className="text-foreground">
                  {service.category ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Tipe harga</dt>
                <dd className="flex items-center gap-2">
                  <PricingTypeBadge type={service.pricing_type} />
                  <span className="text-xs text-muted-foreground">
                    {PRICING_TYPE_LABELS[service.pricing_type]}
                  </span>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Harga aktif</dt>
                <dd className="text-lg font-semibold text-foreground tabular-nums">
                  {formatCurrency(service.current_price)}
                  {pricingUnitLabel(service.pricing_type)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Minimum quantity</dt>
                <dd className="text-foreground">
                  {service.minimum_quantity > 0
                    ? `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(service.minimum_quantity)} ${service.pricing_type === "PER_KG" ? "kg" : "pcs"}`
                    : "Tidak ada minimum"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Estimasi pengerjaan</dt>
                <dd className="text-foreground">
                  {service.estimated_duration_hours} jam
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Terakhir diperbarui</dt>
                <dd className="text-foreground">
                  {formatDateTime(service.updated_at)}
                </dd>
              </div>
            </dl>

            {canManage ? (
              <div className="mt-6 border-t border-border pt-5">
                <ActionForm
                  action={setServiceStatusAction}
                  hiddenFields={{
                    id: service.id,
                    is_active: service.is_active ? "false" : "true",
                  }}
                  label={
                    service.is_active
                      ? "Nonaktifkan layanan"
                      : "Aktifkan layanan"
                  }
                  pendingLabel="Memproses..."
                  confirmMessage={
                    service.is_active
                      ? "Nonaktifkan layanan ini? Layanan nonaktif tidak dapat dipilih untuk pesanan baru."
                      : undefined
                  }
                />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Riwayat harga</CardTitle>
            <CardDescription>
              Sepuluh perubahan harga terakhir untuk layanan ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.items.length === 0 ? (
              <EmptyState
                icon={History}
                title="Belum ada perubahan harga"
                description="Riwayat akan tercatat saat harga layanan diubah."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead className="text-right">Harga lama</TableHead>
                    <TableHead className="text-right">Harga baru</TableHead>
                    <TableHead>Diubah oleh</TableHead>
                    <TableHead>Alasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.items.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDateTime(entry.changed_at)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(entry.old_price)}
                      </TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                        {formatCurrency(entry.new_price)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {entry.changed_by_name ?? "—"}
                      </TableCell>
                      <TableCell className="max-w-xs text-muted-foreground">
                        {entry.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
