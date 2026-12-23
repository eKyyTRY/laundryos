import { History, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listAuditLogs } from "@/services/report.service";
import type { Json } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Audit Log",
};

type AuditPageProps = {
  searchParams: Promise<RawSearchParams>;
};

function JsonPreview({ value }: { value: Json | null }) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <pre className="max-h-56 max-w-xs overflow-auto rounded-md bg-surface-muted p-2 text-[11px] leading-relaxed whitespace-pre-wrap break-all">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export default async function AuditPage({ searchParams }: AuditPageProps) {
  const context = await requirePagePermission("audit.view");
  const search = toSearchRecord(await searchParams);
  const result = await listAuditLogs(search, context);
  const hasFilter = Boolean(
    search.search ||
      search.action ||
      search.entity_type ||
      search.start_date ||
      search.end_date,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="Jejak audit append-only untuk perubahan penting: pesanan, pembayaran, stok, pengeluaran, QC, dan ekspor laporan."
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor="search">Cari aksi/entitas</Label>
              <Input
                id="search"
                name="search"
                type="search"
                defaultValue={search.search ?? ""}
                placeholder="mis. payment atau order"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="action">Aksi</Label>
              <Input
                id="action"
                name="action"
                defaultValue={search.action ?? ""}
                placeholder="mis. payment.verify"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="entity_type">Jenis entitas</Label>
              <Input
                id="entity_type"
                name="entity_type"
                defaultValue={search.entity_type ?? ""}
                placeholder="mis. payments"
              />
            </div>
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
            <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
              <Button type="submit" size="sm" className="h-10">
                <Search aria-hidden="true" />
                Filter
              </Button>
              {hasFilter ? (
                <Button asChild variant="outline" size="sm" className="h-10">
                  <Link href="/audit">Reset</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={History}
          title="Belum ada audit log"
          description={
            hasFilter
              ? "Tidak ada catatan audit yang cocok dengan filter."
              : "Aktivitas penting akan tercatat otomatis di sini."
          }
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Waktu</TableHead>
                <TableHead>Aktor</TableHead>
                <TableHead>Aksi</TableHead>
                <TableHead>Entitas</TableHead>
                <TableHead>Perubahan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(item.created_at)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.user_name ?? "Sistem"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-xs font-normal">
                      {item.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium">{item.entity_type}</span>
                    {item.entity_id ? (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {item.entity_id}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <details className="text-xs">
                      <summary className="cursor-pointer font-medium text-primary">
                        Lihat detail
                      </summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div>
                          <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                            Sebelum
                          </p>
                          <JsonPreview value={item.old_values} />
                        </div>
                        <div>
                          <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                            Sesudah
                          </p>
                          <JsonPreview value={item.new_values} />
                        </div>
                      </div>
                    </details>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Pagination
            meta={result.meta}
            basePath="/audit"
            searchParams={search}
          />
        </>
      )}
    </div>
  );
}
