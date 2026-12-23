import { ArrowLeft, Package, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { ActiveStatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { InventoryTransactionForm } from "@/features/inventory/components/inventory-transaction-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { INVENTORY_TRANSACTION_LABELS } from "@/lib/domain/constants";
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
} from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  getInventoryItem,
  listInventoryHistory,
} from "@/services/inventory.service";

export const metadata: Metadata = {
  title: "Detail item inventaris",
};

type InventoryDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
};

export default async function InventoryDetailPage({
  params,
  searchParams,
}: InventoryDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("inventory.view");
  const search = toSearchRecord(await searchParams);
  const item = await getInventoryItem(id, context).catch((error) =>
    handlePageNotFound(error),
  );
  const history = await listInventoryHistory(item.id, search, context);
  const canManage = context.permissions.has("inventory.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title={item.name}
        description={`${formatQuantity(item.current_stock)} ${item.unit} tersedia · minimum ${formatQuantity(item.minimum_stock)} ${item.unit}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/inventory">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href={`/inventory/${item.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit item
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ActiveStatusBadge active={item.is_active} />
        {item.is_low_stock ? (
          <Badge variant="warning">Stok minimum</Badge>
        ) : null}
      </div>

      {item.is_low_stock ? (
        <Alert>
          <Package aria-hidden="true" />
          <AlertDescription>
            Stok saat ini {formatQuantity(item.current_stock)} {item.unit},
            mencapai atau di bawah stok minimum{" "}
            {formatQuantity(item.minimum_stock)} {item.unit}.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi item</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">SKU</dt>
                <dd className="text-foreground">{item.sku ?? "—"}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Kategori</dt>
                <dd className="text-foreground">
                  {item.category_name ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Supplier</dt>
                <dd className="text-foreground">
                  {item.supplier_name ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Stok saat ini</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatQuantity(item.current_stock)} {item.unit}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Harga rata-rata</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatCurrency(item.average_purchase_price)} / {item.unit}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Catat transaksi stok</CardTitle>
            <CardDescription>
              Setiap perubahan stok tercatat di buku transaksi dan audit log.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canManage ? (
              item.is_active ? (
                <InventoryTransactionForm
                  itemId={item.id}
                  unit={item.unit}
                  averagePurchasePrice={item.average_purchase_price}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Item nonaktif tidak dapat menerima transaksi baru.
                </p>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                Hanya OWNER yang dapat mencatat transaksi stok.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat transaksi</CardTitle>
          <CardDescription>
            Buku transaksi stok bersifat append-only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {history.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada transaksi stok untuk item ini.
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Tipe</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead className="text-right">Biaya satuan</TableHead>
                    <TableHead>Catatan</TableHead>
                    <TableHead>Oleh</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.items.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {formatDateTime(transaction.created_at)}
                      </TableCell>
                      <TableCell className="font-medium">
                        {INVENTORY_TRANSACTION_LABELS[
                          transaction.transaction_type
                        ]}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {transaction.quantity > 0 ? "+" : ""}
                        {formatQuantity(transaction.quantity)} {item.unit}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {transaction.unit_cost !== null
                          ? formatCurrency(transaction.unit_cost)
                          : "—"}
                      </TableCell>
                      <TableCell className="max-w-64 text-xs text-muted-foreground">
                        {transaction.notes ?? "—"}
                        {transaction.reference_type === "order" &&
                        transaction.reference_id ? (
                          <Link
                            href={`/orders/${transaction.reference_id}`}
                            className="block text-primary hover:underline"
                          >
                            Lihat pesanan
                          </Link>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {transaction.created_by_name ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                meta={history.meta}
                basePath={`/inventory/${item.id}`}
                searchParams={search}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
