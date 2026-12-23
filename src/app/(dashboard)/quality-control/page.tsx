import { ClipboardCheck, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/lib/auth/guards";
import { QC_STATUS_LABELS } from "@/lib/domain/constants";
import { formatDate } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listOrders } from "@/services/order.service";
import { getQualityCheckStatusMap } from "@/services/quality-control.service";

export const metadata: Metadata = {
  title: "Quality Control",
};

type QualityControlPageProps = {
  searchParams: Promise<RawSearchParams>;
};

const QC_BADGE_VARIANT: Record<
  "DRAFT" | "PASSED" | "FAILED",
  "secondary" | "success" | "danger"
> = {
  DRAFT: "secondary",
  PASSED: "success",
  FAILED: "danger",
};

export default async function QualityControlPage({
  searchParams,
}: QualityControlPageProps) {
  const context = await requirePagePermission("qc.view");
  const search = toSearchRecord(await searchParams);
  const result = await listOrders(
    { ...search, status: "QUALITY_CONTROL" },
    context,
  );
  const statusMap = await getQualityCheckStatusMap(
    result.items.map((order) => order.id),
    context,
  );
  const canManageTemplates = context.permissions.has("settings.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quality Control"
        description="Periksa pesanan yang berada di tahap Quality control sebelum dikemas dan siap diambil."
        actions={
          canManageTemplates ? (
            <Button asChild variant="outline">
              <Link href="/quality-control/templates">
                <Settings2 aria-hidden="true" />
                Template QC
              </Link>
            </Button>
          ) : null
        }
      />

      {result.items.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada pesanan di tahap Quality control"
          description="Pesanan akan muncul di sini setelah statusnya diubah ke Quality control."
          action={
            <Button asChild variant="outline">
              <Link href="/operations">Buka antrean operasional</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pesanan</TableHead>
                <TableHead>Pelanggan</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Status QC</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((order) => {
                const qcStatus = statusMap.get(order.id);
                return (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link
                        href={`/orders/${order.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {order.order_number}
                      </Link>
                    </TableCell>
                    <TableCell>{order.customer_name}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDate(order.order_date)}
                    </TableCell>
                    <TableCell>
                      {qcStatus ? (
                        <Badge variant={QC_BADGE_VARIANT[qcStatus]}>
                          {QC_STATUS_LABELS[qcStatus] ?? qcStatus}
                        </Badge>
                      ) : (
                        <Badge variant="outline">Belum dimulai</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/quality-control/${order.id}`}>
                          {qcStatus ? "Lihat QC" : "Mulai QC"}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination
            meta={result.meta}
            basePath="/quality-control"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
