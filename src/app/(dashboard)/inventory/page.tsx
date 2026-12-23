import {
  AlertTriangle,
  FolderTree,
  Package,
  Plus,
  Search,
  Truck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { ActiveStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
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
import { formatCurrency, formatQuantity } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  listInventoryCategories,
  listInventoryItems,
} from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Inventaris",
};

type InventoryPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function InventoryPage({
  searchParams,
}: InventoryPageProps) {
  const context = await requirePagePermission("inventory.view");
  const search = toSearchRecord(await searchParams);
  const canManage = context.permissions.has("inventory.manage");
  const [result, categories] = await Promise.all([
    listInventoryItems(search, context),
    listInventoryCategories(context),
  ]);
  const hasFilter = Boolean(
    search.search || search.category_id || search.is_active,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventaris"
        description="Stok bahan laundry, kategori, supplier, pergerakan stok, dan peringatan stok minimum."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/inventory/alerts">
                <AlertTriangle aria-hidden="true" />
                Peringatan stok
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/inventory/categories">
                <FolderTree aria-hidden="true" />
                Kategori
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/inventory/suppliers">
                <Truck aria-hidden="true" />
                Supplier
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href="/inventory/new">
                  <Plus aria-hidden="true" />
                  Tambah item
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="search">Cari item</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Nama atau SKU"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category_id">Kategori</Label>
              <Select
                id="category_id"
                name="category_id"
                defaultValue={search.category_id ?? ""}
              >
                <option value="">Semua kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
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
            <div className="flex gap-2">
              <Button type="submit">
                <Search aria-hidden="true" />
                Terapkan
              </Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/inventory">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={hasFilter ? "Tidak ada item cocok" : "Belum ada item inventaris"}
          description={
            hasFilter
              ? "Ubah filter untuk melihat item lain."
              : canManage
                ? "Tambahkan item bahan laundry untuk mulai mencatat stok."
                : "Item inventaris yang ditambahkan akan tampil di sini."
          }
          action={
            canManage && !hasFilter ? (
              <Button asChild>
                <Link href="/inventory/new">
                  <Plus aria-hidden="true" />
                  Tambah item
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
                <TableHead>Item</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead className="text-right">Stok</TableHead>
                <TableHead className="text-right">Minimum</TableHead>
                <TableHead className="text-right">Harga rata-rata</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link
                      href={`/inventory/${item.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {item.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {item.sku ? `SKU ${item.sku}` : "Tanpa SKU"}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.category_name ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatQuantity(item.current_stock)} {item.unit}
                    {item.is_low_stock ? (
                      <Badge variant="warning" className="ml-2">
                        Stok minimum
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {formatQuantity(item.minimum_stock)} {item.unit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(item.average_purchase_price)}
                  </TableCell>
                  <TableCell>
                    <ActiveStatusBadge active={item.is_active} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/inventory/${item.id}`}>Detail</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/inventory"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
