import { AlertTriangle, ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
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
import { setNegativePolicyAction } from "@/features/inventory/actions";
import { ActionForm } from "@/features/shared/components/action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { formatQuantity } from "@/lib/utils/format";
import {
  getNegativeStockPolicy,
  listLowStockItems,
} from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Peringatan stok",
};

export default async function InventoryAlertsPage() {
  const context = await requirePagePermission("inventory.view");
  const [items, allowNegative] = await Promise.all([
    listLowStockItems(context),
    getNegativeStockPolicy(context),
  ]);
  const canManagePolicy = context.permissions.has("settings.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Peringatan stok minimum"
        description="Item aktif dengan stok saat ini sama dengan atau di bawah stok minimum."
        actions={
          <Button asChild variant="outline">
            <Link href="/inventory">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Stok aman"
          description="Tidak ada item yang mencapai stok minimum saat ini."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Stok</TableHead>
              <TableHead className="text-right">Minimum</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">
                  <Link
                    href={`/inventory/${item.id}`}
                    className="text-primary hover:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {item.category_name ?? "Tanpa kategori"}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatQuantity(item.current_stock)} {item.unit}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatQuantity(item.minimum_stock)} {item.unit}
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
      )}

      <Card>
        <CardHeader>
          <CardTitle>Kebijakan stok negatif</CardTitle>
          <CardDescription>
            Secara default stok negatif ditolak. Hanya OWNER yang dapat
            mengizinkan stok negatif sementara; semua transaksi tetap tercatat
            dan diaudit.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-foreground">
            Status saat ini:{" "}
            <span className="font-semibold">
              {allowNegative
                ? "Stok negatif diizinkan"
                : "Stok negatif ditolak"}
            </span>
          </p>
          {canManagePolicy ? (
            <ActionForm
              action={setNegativePolicyAction}
              hiddenFields={{ allow: allowNegative ? "false" : "true" }}
              label={
                allowNegative
                  ? "Tolak stok negatif kembali"
                  : "Izinkan stok negatif"
              }
              pendingLabel="Menyimpan..."
              variant={allowNegative ? "outline" : "destructive"}
              confirmMessage={
                allowNegative
                  ? "Aktifkan kembali larangan stok negatif?"
                  : "Izinkan stok negatif? Gunakan hanya untuk koreksi yang disengaja."
              }
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Perubahan kebijakan hanya dapat dilakukan OWNER.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
