import { ArrowRight, ReceiptText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { VerificationStatusBadge } from "@/components/shared/status-badge";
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
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "@/lib/domain/constants";
import { formatCurrency, formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listPayments } from "@/services/payment.service";

export const metadata: Metadata = {
  title: "Keuangan",
};

type FinancePageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function FinancePage({ searchParams }: FinancePageProps) {
  const context = await requirePagePermission("payments.view");
  const search = toSearchRecord(await searchParams);
  const canViewExpenses = context.permissions.has("expenses.view");
  const canCreateExpense = context.permissions.has("expenses.create");
  const result = await listPayments(search, context);
  const hasFilter = Boolean(
    search.search || search.payment_method || search.verification_status,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Keuangan"
        description="Pembayaran pesanan, verifikasi pembayaran digital, dan pengeluaran operasional."
        actions={
          canViewExpenses ? (
            <Button asChild variant="outline">
              <Link href="/finance/expenses">
                <ReceiptText aria-hidden="true" />
                Pengeluaran
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="search">Cari pembayaran</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Nomor pembayaran atau referensi"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment_method">Metode</Label>
              <Select
                id="payment_method"
                name="payment_method"
                defaultValue={search.payment_method ?? ""}
              >
                <option value="">Semua metode</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="verification_status">Verifikasi</Label>
              <Select
                id="verification_status"
                name="verification_status"
                defaultValue={search.verification_status ?? ""}
              >
                <option value="">Semua status</option>
                {Object.entries(VERIFICATION_STATUS_LABELS).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ),
                )}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit">
                <Search aria-hidden="true" />
                Terapkan
              </Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/finance">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={hasFilter ? "Tidak ada pembayaran cocok" : "Belum ada pembayaran"}
          description={
            hasFilter
              ? "Ubah kata kunci atau filter untuk melihat pembayaran lain."
              : "Pembayaran dicatat dari halaman detail pesanan."
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nomor pembayaran</TableHead>
                <TableHead>Pesanan</TableHead>
                <TableHead>Metode</TableHead>
                <TableHead className="text-right">Nominal</TableHead>
                <TableHead>Verifikasi</TableHead>
                <TableHead>Waktu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="font-medium">
                    {payment.payment_number}
                    {payment.reference_number ? (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Ref: {payment.reference_number}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {payment.order_id ? (
                      <Link
                        href={`/orders/${payment.order_id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {payment.order_number ?? "Lihat pesanan"}
                      </Link>
                    ) : (
                      "—"
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {payment.customer_name ?? ""}
                    </span>
                  </TableCell>
                  <TableCell>
                    {PAYMENT_METHOD_LABELS[payment.payment_method]}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(payment.amount)}
                    {payment.reversed_amount > 0 ? (
                      <span className="block text-xs text-muted-foreground">
                        Dibalik {formatCurrency(payment.reversed_amount)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <VerificationStatusBadge
                      status={payment.verification_status}
                    />
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(payment.received_at ?? payment.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/finance"
            searchParams={search}
          />
        </div>
      )}

      {canCreateExpense ? (
        <div className="flex justify-end">
          <Button asChild variant="outline">
            <Link href="/finance/expenses/new">
              Catat pengeluaran
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
