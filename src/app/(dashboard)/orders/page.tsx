import { ClipboardList, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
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
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/domain/constants";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listOrders } from "@/services/order.service";

export const metadata: Metadata = {
  title: "Pesanan",
};

type OrdersPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const context = await requirePagePermission("orders.view");
  const search = toSearchRecord(await searchParams);
  const canViewFinancials = context.permissions.has("payments.view");
  const canCreate = context.permissions.has("orders.create");
  const result = await listOrders(search, context);
  const hasFilter = Boolean(
    search.search ||
      search.status ||
      search.payment_status ||
      search.customer_id ||
      search.start_date ||
      search.end_date,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pesanan"
        description="Kelola pesanan yang masuk dan pantau status pengerjaannya."
        actions={
          canCreate ? (
            <Button asChild>
              <Link href="/orders/new">
                <Plus aria-hidden="true" />
                Buat pesanan
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
          >
            {search.customer_id ? (
              <input
                type="hidden"
                name="customer_id"
                value={search.customer_id}
              />
            ) : null}
            <div className="space-y-2 lg:col-span-2">
              <Label htmlFor="search">Cari pesanan</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Nomor pesanan, nama, atau telepon"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status pesanan</Label>
              <Select
                id="status"
                name="status"
                defaultValue={search.status ?? ""}
              >
                <option value="">Semua status</option>
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {ORDER_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>
            {canViewFinancials ? (
              <div className="space-y-2">
                <Label htmlFor="payment_status">Pembayaran</Label>
                <Select
                  id="payment_status"
                  name="payment_status"
                  defaultValue={search.payment_status ?? ""}
                >
                  <option value="">Semua pembayaran</option>
                  {PAYMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PAYMENT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="start_date">Dari tanggal</Label>
              <Input
                id="start_date"
                name="start_date"
                type="date"
                defaultValue={search.start_date ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_date">Sampai tanggal</Label>
              <Input
                id="end_date"
                name="end_date"
                type="date"
                defaultValue={search.end_date ?? ""}
              />
            </div>
            <div className="flex items-center gap-2 lg:col-span-6">
              <Button type="submit">
                <Search aria-hidden="true" />
                Terapkan filter
              </Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/orders">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={
            hasFilter ? "Pesanan tidak ditemukan" : "Belum ada pesanan"
          }
          description={
            hasFilter
              ? "Coba ubah kata kunci, status, atau rentang tanggal."
              : canCreate
                ? "Buat pesanan pertama untuk mulai mencatat pekerjaan laundry."
                : "Pesanan yang masuk akan tampil di sini."
          }
          action={
            canCreate && !hasFilter ? (
              <Button asChild>
                <Link href="/orders/new">
                  <Plus aria-hidden="true" />
                  Buat pesanan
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
                <TableHead>Pesanan</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Jatuh tempo</TableHead>
                <TableHead>Status</TableHead>
                {canViewFinancials ? (
                  <>
                    <TableHead>Pembayaran</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </>
                ) : null}
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>
                    <Link
                      href={`/orders/${order.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {order.order_number}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {order.customer_name}
                      {order.customer_phone
                        ? ` · ${order.customer_phone}`
                        : ""}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(order.order_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {order.due_date ? formatDate(order.due_date) : "—"}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={order.order_status} />
                  </TableCell>
                  {canViewFinancials ? (
                    <>
                      <TableCell>
                        {order.payment_status ? (
                          <PaymentStatusBadge
                            status={order.payment_status}
                          />
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                        {order.total_amount !== null
                          ? formatCurrency(order.total_amount)
                          : "—"}
                      </TableCell>
                    </>
                  ) : null}
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/orders/${order.id}`}>Detail</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/orders"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
