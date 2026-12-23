import { Plus, Search, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { ActiveStatusBadge } from "@/components/shared/status-badge";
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
import { formatDate } from "@/lib/utils/format";
import { formatPhoneForDisplay } from "@/lib/utils/phone";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listCustomers } from "@/services/customer.service";

export const metadata: Metadata = {
  title: "Pelanggan",
};

type CustomersPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function CustomersPage({
  searchParams,
}: CustomersPageProps) {
  const context = await requirePagePermission("customers.view");
  const search = toSearchRecord(await searchParams);
  const result = await listCustomers(search, context);
  const canManage = context.permissions.has("customers.manage");
  const hasFilter = Boolean(search.search || search.is_active);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pelanggan"
        description="Cari pelanggan berdasarkan nama atau nomor telepon, lalu buka riwayat pesanannya."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/customers/new">
                <Plus aria-hidden="true" />
                Tambah pelanggan
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="search">Cari pelanggan</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="Nama atau nomor telepon"
              />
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
                  <Link href="/customers">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            hasFilter
              ? "Pelanggan tidak ditemukan"
              : "Belum ada pelanggan"
          }
          description={
            hasFilter
              ? "Coba kata kunci lain atau ubah filter status."
              : canManage
                ? "Tambahkan pelanggan agar pesanan bisa dibuat."
                : "Pelanggan yang ditambahkan akan tampil di sini."
          }
          action={
            canManage && !hasFilter ? (
              <Button asChild>
                <Link href="/customers/new">
                  <Plus aria-hidden="true" />
                  Tambah pelanggan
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
                <TableHead>Pelanggan</TableHead>
                <TableHead>Alamat</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Terdaftar</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((customer) => (
                <TableRow key={customer.id}>
                  <TableCell>
                    <Link
                      href={`/customers/${customer.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {customer.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {formatPhoneForDisplay(customer.phone)}
                    </p>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">
                    {customer.address ?? "—"}
                  </TableCell>
                  <TableCell>
                    <ActiveStatusBadge active={customer.is_active} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(customer.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/customers/${customer.id}`}>Detail</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/customers"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
