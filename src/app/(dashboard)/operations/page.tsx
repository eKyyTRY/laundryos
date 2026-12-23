import { ArrowRight, Clock, ListChecks, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";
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
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  WORKFLOW_STATUSES,
} from "@/lib/domain/constants";
import { formatCurrency, formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  getOperationsOverview,
  listQueueOrders,
} from "@/services/workflow.service";

export const metadata: Metadata = {
  title: "Operasional",
};

type OperationsPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function OperationsPage({
  searchParams,
}: OperationsPageProps) {
  const context = await requirePagePermission("workflow.view");
  const search = toSearchRecord(await searchParams);
  const [overview, queue] = await Promise.all([
    getOperationsOverview(context),
    listQueueOrders(search, context),
  ]);
  const canViewFinancials = context.permissions.has("payments.view");
  const hasFilter = Boolean(
    search.scope || search.status || search.search,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operasional"
        description="Pantau antrean pengerjaan, pesanan terlambat, dan yang mendekati jatuh tempo."
        actions={
          <Button asChild variant="outline">
            <Link href="/scan">Scan QR</Link>
          </Button>
        }
      />

      <section
        aria-label="Ringkasan antrean"
        className="grid gap-4 sm:grid-cols-3"
      >
        <StatCard
          label="Pesanan aktif"
          value={String(overview.active_total)}
          hint="Belum selesai atau dibatalkan"
          icon={ListChecks}
        />
        <StatCard
          label="Terlambat"
          value={String(overview.overdue_total)}
          hint="Melewati jatuh tempo"
          icon={TriangleAlert}
        />
        <StatCard
          label="Jatuh tempo ≤ 24 jam"
          value={String(overview.due_soon_total)}
          hint="Perlu segera diselesaikan"
          icon={Clock}
        />
      </section>

      <Card className="py-4">
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {WORKFLOW_STATUSES.filter((status) => status !== "COMPLETED").map(
              (status) => (
                <Link
                  key={status}
                  href={`/operations?status=${status}&scope=active`}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted"
                >
                  {ORDER_STATUS_LABELS[status]}
                  <span className="rounded-full bg-surface-muted px-1.5 py-0.5 tabular-nums">
                    {overview.counts[status] ?? 0}
                  </span>
                </Link>
              ),
            )}
          </div>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_170px_200px_auto] lg:items-end"
          >
            <div className="space-y-2">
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
              <Label htmlFor="scope">Tampilan</Label>
              <Select id="scope" name="scope" defaultValue={search.scope ?? "active"}>
                <option value="active">Pesanan aktif</option>
                <option value="overdue">Terlambat</option>
                <option value="due_soon">Jatuh tempo ≤ 24 jam</option>
                <option value="all">Semua pesanan</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select id="status" name="status" defaultValue={search.status ?? ""}>
                <option value="">Semua status</option>
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {ORDER_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit">Terapkan</Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/operations">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {queue.items.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Tidak ada pesanan di antrean"
          description="Ubah filter atau tampilan untuk melihat pesanan lain."
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pesanan</TableHead>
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
              {queue.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link
                      href={`/orders/${item.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {item.order_number}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {item.customer_name}
                      {item.customer_phone ? ` · ${item.customer_phone}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="block text-muted-foreground">
                      {item.due_date ? formatDateTime(item.due_date) : "—"}
                    </span>
                    {item.is_overdue ? (
                      <Badge variant="danger" className="mt-1">
                        Terlambat
                      </Badge>
                    ) : item.is_due_soon ? (
                      <Badge variant="warning" className="mt-1">
                        Segera
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={item.order_status} />
                  </TableCell>
                  {canViewFinancials ? (
                    <>
                      <TableCell>
                        {item.payment_status ? (
                          <PaymentStatusBadge status={item.payment_status} />
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                        {item.total_amount !== null
                          ? formatCurrency(item.total_amount)
                          : "—"}
                      </TableCell>
                    </>
                  ) : null}
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/orders/${item.id}`}>
                        Buka
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={queue.meta}
            basePath="/operations"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
