import {
  ArrowLeft,
  CalendarClock,
  ClipboardList,
  Pencil,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  ActiveStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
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
import { setCustomerStatusAction } from "@/features/customers/actions";
import { ActionForm } from "@/features/shared/components/action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { isAppError } from "@/lib/errors";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { formatPhoneForDisplay } from "@/lib/utils/phone";
import { getCustomer, getCustomerStats } from "@/services/customer.service";
import { listOrders } from "@/services/order.service";

export const metadata: Metadata = {
  title: "Detail pelanggan",
};

type CustomerDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function CustomerDetailPage({
  params,
}: CustomerDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("customers.view");
  const canManage = context.permissions.has("customers.manage");

  let customer;
  try {
    customer = await getCustomer(id, context);
  } catch (error) {
    if (isAppError(error) && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const [stats, orders] = await Promise.all([
    getCustomerStats(customer.id, context).catch((error) =>
      handlePageNotFound(error),
    ),
    listOrders(
      { customer_id: customer.id, limit: "10" },
      context,
    ).catch((error) => handlePageNotFound(error)),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        description={`Terdaftar ${formatDate(customer.created_at)} · ${formatPhoneForDisplay(customer.phone)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/customers">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href={`/customers/${customer.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit pelanggan
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <section
        aria-label="Statistik pelanggan"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total pesanan"
          value={String(stats.total_orders)}
          icon={ClipboardList}
        />
        {stats.total_spending !== null ? (
          <StatCard
            label="Total belanja"
            value={formatCurrency(stats.total_spending)}
            hint="Tidak termasuk pesanan dibatalkan"
            icon={Wallet}
          />
        ) : null}
        {stats.total_paid !== null ? (
          <StatCard
            label="Total dibayar"
            value={formatCurrency(stats.total_paid)}
            hint="Pembayaran terverifikasi"
            icon={Wallet}
          />
        ) : null}
        <StatCard
          label="Pesanan terakhir"
          value={
            stats.last_order_at ? formatDate(stats.last_order_at) : "—"
          }
          icon={CalendarClock}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi pelanggan</CardTitle>
            <CardDescription>
              Data kontak dan catatan internal pelanggan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <ActiveStatusBadge active={customer.is_active} />
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Nomor telepon</dt>
                <dd className="text-foreground">
                  {formatPhoneForDisplay(customer.phone)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Alamat</dt>
                <dd className="whitespace-pre-line text-foreground">
                  {customer.address ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Catatan</dt>
                <dd className="whitespace-pre-line text-foreground">
                  {customer.notes ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Terakhir diperbarui</dt>
                <dd className="text-foreground">
                  {formatDateTime(customer.updated_at)}
                </dd>
              </div>
            </dl>

            {canManage ? (
              <div className="mt-6 border-t border-border pt-5">
                <ActionForm
                  action={setCustomerStatusAction}
                  hiddenFields={{
                    id: customer.id,
                    is_active: customer.is_active ? "false" : "true",
                  }}
                  label={
                    customer.is_active
                      ? "Nonaktifkan pelanggan"
                      : "Aktifkan pelanggan"
                  }
                  pendingLabel="Memproses..."
                  confirmMessage={
                    customer.is_active
                      ? "Nonaktifkan pelanggan ini? Pelanggan nonaktif tidak dapat dipilih untuk pesanan baru."
                      : undefined
                  }
                />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Riwayat pesanan</CardTitle>
            <CardDescription>
              Sepuluh pesanan terakhir milik pelanggan ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {orders.items.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="Belum ada pesanan"
                description="Pesanan pelanggan ini akan tampil di sini setelah dibuat."
              />
            ) : (
              <div className="space-y-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nomor</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Pembayaran</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.items.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell>
                          <Link
                            href={`/orders/${order.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {order.order_number}
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {formatDate(order.order_date)}
                        </TableCell>
                        <TableCell>
                          <OrderStatusBadge status={order.order_status} />
                        </TableCell>
                        <TableCell>
                          {order.payment_status ? (
                            <PaymentStatusBadge
                              status={order.payment_status}
                            />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {order.total_amount !== null
                            ? formatCurrency(order.total_amount)
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {orders.meta.total > orders.items.length ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link
                      href={`/orders?customer_id=${customer.id}`}
                    >
                      Lihat semua pesanan pelanggan
                    </Link>
                  </Button>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
