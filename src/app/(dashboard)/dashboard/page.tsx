import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Package,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
  Workflow,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";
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
import { ReportChart } from "@/features/reports/components/report-chart";
import { requirePagePermission } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/permissions/codes";
import { formatDate, formatDateTime, formatQuantity } from "@/lib/utils/format";
import { formatCurrency } from "@/lib/utils/format";
import { getDashboardView } from "@/services/report.service";

export const metadata: Metadata = {
  title: "Dasbor",
};

export default async function DashboardPage() {
  const context = await requirePagePermission("dashboard.view");
  const view = await getDashboardView(context);
  const { summary } = view;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Selamat datang, ${context.fullName}`}
        description={`Ringkasan operasional laundry untuk ${formatDate(`${view.today}T12:00:00+07:00`)} (Asia/Jakarta).`}
        actions={
          <div className="flex items-center gap-2">
            {context.permissions.has("reports.operational.view") ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/reports">
                  Lihat laporan
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
            <Badge variant="secondary">{ROLE_LABELS[context.role]}</Badge>
          </div>
        }
      />

      <section
        aria-label="Ringkasan operasional hari ini"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <StatCard
          label="Total pesanan hari ini"
          value={new Intl.NumberFormat("id-ID").format(summary.total_orders_today)}
          hint="Semua status pesanan"
          icon={ClipboardList}
        />
        <StatCard
          label="Pesanan baru"
          value={new Intl.NumberFormat("id-ID").format(summary.new_orders)}
          hint="Status diterima"
          icon={Receipt}
        />
        <StatCard
          label="Sedang diproses"
          value={new Intl.NumberFormat("id-ID").format(summary.in_progress_orders)}
          hint="Sortir s/d pengemasan"
          icon={Workflow}
        />
        <StatCard
          label="Siap diambil"
          value={new Intl.NumberFormat("id-ID").format(summary.ready_for_pickup_orders)}
          hint="Menunggu pelanggan"
          icon={CheckCircle2}
        />
        <StatCard
          label="Pesanan terlambat"
          value={new Intl.NumberFormat("id-ID").format(summary.overdue_orders)}
          hint="Melewati jatuh tempo"
          icon={AlertTriangle}
        />
      </section>

      {view.includeFinancial ? (
        <section
          aria-label="Ringkasan finansial hari ini"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
        >
          <StatCard
            label="Omzet hari ini"
            value={formatCurrency(summary.revenue_today ?? 0)}
            hint="Pesanan non-batal hari ini"
            icon={TrendingUp}
          />
          <StatCard
            label="Pembayaran diterima"
            value={formatCurrency(summary.cash_received_today ?? 0)}
            hint="Terverifikasi dikurangi reversal"
            icon={Wallet}
          />
          <StatCard
            label="Piutang pesanan"
            value={formatCurrency(summary.receivables ?? 0)}
            hint="Sisa tagihan semua pesanan aktif"
            icon={Clock}
          />
          <StatCard
            label="Pengeluaran hari ini"
            value={formatCurrency(summary.expenses_today ?? 0)}
            hint="Pengeluaran aktif"
            icon={TrendingDown}
          />
          <StatCard
            label="Estimasi laba bersih"
            value={formatCurrency(summary.net_profit_estimate ?? 0)}
            hint="Estimasi: omzet - pengeluaran"
            icon={Wallet}
          />
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {view.includeFinancial ? (
          <ReportChart
            title="Tren omzet 30 hari terakhir"
            series={[{ key: "revenue", label: "Omzet", kind: "currency" }]}
            points={view.trend.series.map((row) => ({
              date: row.date,
              revenue: row.revenue ?? 0,
            }))}
            emptyMessage="Belum ada omzet pada 30 hari terakhir."
          />
        ) : null}
        <ReportChart
          title="Tren jumlah pesanan 30 hari terakhir"
          series={[{ key: "order_count", label: "Jumlah pesanan", kind: "number" }]}
          points={view.trend.series.map((row) => ({
            date: row.date,
            order_count: row.order_count,
          }))}
          emptyMessage="Belum ada pesanan pada 30 hari terakhir."
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Pesanan terbaru</CardTitle>
              <CardDescription>5 pesanan yang terakhir dicatat.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/orders">
                Semua
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {view.recentOrders.length === 0 ? (
              <EmptyState
                title="Belum ada pesanan"
                description="Pesanan baru akan tampil di sini."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pesanan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {view.recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {order.order_number}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {order.customer_name} · {formatDateTime(order.created_at)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <OrderStatusBadge status={order.order_status} />
                          {order.payment_status ? (
                            <PaymentStatusBadge status={order.payment_status} />
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {order.total_amount !== null
                          ? formatCurrency(order.total_amount)
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Jatuh tempo terdekat</CardTitle>
              <CardDescription>Terlambat atau jatuh tempo dalam 24 jam.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/operations">
                Antrean
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {view.dueSoon.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="Tidak ada jatuh tempo dekat"
                description="Semua pesanan aktif masih dalam jadwal."
              />
            ) : (
              <ul className="space-y-3">
                {view.dueSoon.map((order) => (
                  <li
                    key={order.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {order.customer_name}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge variant={order.is_overdue ? "danger" : "warning"}>
                        {order.is_overdue ? "Terlambat" : "Segera"}
                      </Badge>
                      <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground">
                        {formatDateTime(order.due_date)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {view.canViewPayments ? (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Belum lunas</CardTitle>
                <CardDescription>Pesanan dengan status belum bayar atau sebagian.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/finance">
                  Keuangan
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {view.unpaid.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="Semua pesanan lunas"
                  description="Tidak ada tagihan yang menunggu pembayaran."
                />
              ) : (
                <ul className="space-y-2.5">
                  {view.unpaid.map((order) => (
                    <li
                      key={order.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/orders/${order.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          {order.order_number}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {order.customer_name}
                          {order.due_date
                            ? ` · jatuh tempo ${formatDateTime(order.due_date)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <PaymentStatusBadge status={order.payment_status} />
                        {order.total_amount !== null ? (
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {formatCurrency(order.total_amount)}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        {view.canViewInventory ? (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Stok menipis</CardTitle>
                <CardDescription>Item aktif dengan stok di bawah atau sama dengan minimum.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/inventory/alerts">
                  Peringatan
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {view.lowStock.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Stok aman"
                  description="Tidak ada item yang berada di bawah stok minimum."
                />
              ) : (
                <ul className="space-y-2.5">
                  {view.lowStock.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/inventory/${item.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          Minimum {formatQuantity(item.minimum_stock)} {item.unit}
                        </p>
                      </div>
                      <Badge variant="warning">
                        {formatQuantity(item.current_stock)} {item.unit}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {view.servicePerformance.length > 0 || view.expenseBreakdown.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {view.servicePerformance.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Performa layanan bulan ini</CardTitle>
                <CardDescription>Layanan teratas berdasarkan jumlah item.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {view.servicePerformance.map((service) => (
                    <li
                      key={service.service_name}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{service.service_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {service.order_count} pesanan · {service.item_count} item ·{" "}
                          {formatQuantity(service.total_quantity)} qty
                        </p>
                      </div>
                      {service.revenue !== null ? (
                        <span className="text-sm font-medium tabular-nums">
                          {formatCurrency(service.revenue)}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {view.expenseBreakdown.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pengeluaran bulan ini</CardTitle>
                <CardDescription>Total pengeluaran aktif per kategori.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {view.expenseBreakdown.map((category) => (
                    <li
                      key={category.category_name}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                    >
                      <span className="text-sm font-medium">{category.category_name}</span>
                      <span className="text-sm font-medium tabular-nums">
                        {formatCurrency(category.total_amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
