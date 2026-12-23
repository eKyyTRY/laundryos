import { Plus, Search, Shirt } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import {
  ActiveStatusBadge,
  PricingTypeBadge,
} from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  PRICING_TYPES,
  PRICING_TYPE_LABELS,
} from "@/lib/domain/constants";
import { formatCurrency } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listServices } from "@/services/service-catalog.service";

export const metadata: Metadata = {
  title: "Layanan",
};

type ServicesPageProps = {
  searchParams: Promise<RawSearchParams>;
};

function pricingUnitLabel(pricingType: string): string {
  if (pricingType === "PER_KG") return "/kg";
  if (pricingType === "PER_ITEM") return "/pcs";
  return "";
}

export default async function ServicesPage({
  searchParams,
}: ServicesPageProps) {
  const context = await requirePagePermission("services.view");
  const search = toSearchRecord(await searchParams);
  const result = await listServices(search, context);
  const canManage = context.permissions.has("services.manage");
  const hasFilter = Boolean(
    search.search || search.category || search.pricing_type || search.is_active,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Layanan"
        description="Kelola layanan laundry, harga aktif, dan riwayat perubahan harga."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/services/new">
                <Plus aria-hidden="true" />
                Tambah layanan
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_160px_160px_150px_auto] lg:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="search">Cari layanan</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Nama, kategori, atau deskripsi"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Kategori</Label>
              <Input
                id="category"
                name="category"
                defaultValue={search.category ?? ""}
                placeholder="cth. Kiloan"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pricing_type">Tipe harga</Label>
              <Select
                id="pricing_type"
                name="pricing_type"
                defaultValue={search.pricing_type ?? ""}
              >
                <option value="">Semua tipe</option>
                {PRICING_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {PRICING_TYPE_LABELS[type]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="is_active">Status</Label>
              <Select
                id="is_active"
                name="is_active"
                defaultValue={search.is_active ?? ""}
              >
                <option value="">Semua status</option>
                <option value="true">Aktif</option>
                <option value="false">Nonaktif</option>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit">
                <Search aria-hidden="true" />
                Cari
              </Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/services">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title={
            hasFilter ? "Layanan tidak ditemukan" : "Belum ada layanan"
          }
          description={
            hasFilter
              ? "Coba kata kunci lain atau ubah filter."
              : canManage
                ? "Tambahkan layanan agar pesanan bisa dibuat."
                : "Layanan yang ditambahkan akan tampil di sini."
          }
          action={
            canManage && !hasFilter ? (
              <Button asChild>
                <Link href="/services/new">
                  <Plus aria-hidden="true" />
                  Tambah layanan
                </Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Layanan</TableHead>
                <TableHead>Tipe harga</TableHead>
                <TableHead className="text-right">Harga</TableHead>
                <TableHead className="text-right">Minimum</TableHead>
                <TableHead className="text-right">Estimasi</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((service) => (
                <TableRow key={service.id}>
                  <TableCell>
                    <Link
                      href={`/services/${service.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {service.name}
                    </Link>
                    {service.category ? (
                      <p className="text-xs text-muted-foreground">
                        {service.category}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <PricingTypeBadge type={service.pricing_type} />
                  </TableCell>
                  <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                    {formatCurrency(service.current_price)}
                    {pricingUnitLabel(service.pricing_type)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {service.minimum_quantity > 0
                      ? new Intl.NumberFormat("id-ID", {
                          maximumFractionDigits: 2,
                        }).format(service.minimum_quantity)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {service.estimated_duration_hours} jam
                  </TableCell>
                  <TableCell>
                    <ActiveStatusBadge active={service.is_active} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/services/${service.id}`}>Detail</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/services"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
