import { ArrowLeft, Plus, ReceiptText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { ExpenseStatusBadge } from "@/components/shared/status-badge";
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
import { EXPENSE_STATUSES, EXPENSE_STATUS_LABELS } from "@/lib/domain/constants";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  listExpenseCategories,
  listExpenses,
} from "@/services/expense.service";

export const metadata: Metadata = {
  title: "Pengeluaran",
};

type ExpensesPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function ExpensesPage({
  searchParams,
}: ExpensesPageProps) {
  const context = await requirePagePermission("expenses.view");
  const search = toSearchRecord(await searchParams);
  const canCreate = context.permissions.has("expenses.create");
  const [result, categories] = await Promise.all([
    listExpenses(search, context),
    listExpenseCategories(context),
  ]);
  const hasFilter = Boolean(
    search.search || search.status || search.category_id,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengeluaran"
        description="Catat pengeluaran operasional. Pengeluaran dibatalkan dengan alasan, tidak dihapus."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/finance">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canCreate ? (
              <Button asChild>
                <Link href="/finance/expenses/new">
                  <Plus aria-hidden="true" />
                  Catat pengeluaran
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
              <Label htmlFor="search">Cari deskripsi</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Kata kunci deskripsi"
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
              <Label htmlFor="status">Status</Label>
              <Select
                id="status"
                name="status"
                defaultValue={search.status ?? ""}
              >
                <option value="">Semua status</option>
                {EXPENSE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {EXPENSE_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit">
                <Search aria-hidden="true" />
                Terapkan
              </Button>
              {hasFilter ? (
                <Button asChild variant="ghost">
                  <Link href="/finance/expenses">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={hasFilter ? "Tidak ada pengeluaran cocok" : "Belum ada pengeluaran"}
          description={
            hasFilter
              ? "Ubah filter untuk melihat pengeluaran lain."
              : "Catat pengeluaran operasional agar laporan keuangan lengkap."
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>Deskripsi</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead className="text-right">Nominal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(expense.expense_date)}
                  </TableCell>
                  <TableCell className="font-medium">
                    {expense.description}
                  </TableCell>
                  <TableCell>{expense.category_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(expense.amount)}
                  </TableCell>
                  <TableCell>
                    <ExpenseStatusBadge status={expense.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/finance/expenses/${expense.id}`}>
                        Detail
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/finance/expenses"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
