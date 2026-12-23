import { ArrowLeft, ClipboardCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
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
import { startQualityCheckAction } from "@/features/quality-control/actions";
import { QcForm } from "@/features/quality-control/components/qc-form";
import { ActionForm } from "@/features/shared/components/action-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  ORDER_STATUS_LABELS,
  QC_STATUS_LABELS,
  type OrderStatus,
} from "@/lib/domain/constants";
import { formatDateTime } from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getOrder } from "@/services/order.service";
import {
  getQcPhotoSignedUrl,
  getQualityCheckByOrder,
  type QualityCheckDTO,
} from "@/services/quality-control.service";

export const metadata: Metadata = {
  title: "Pemeriksaan QC",
};

type QcPageProps = {
  params: Promise<{ orderId: string }>;
};

const QC_BADGE_VARIANT: Record<
  QualityCheckDTO["status"],
  "secondary" | "success" | "danger"
> = {
  DRAFT: "secondary",
  PASSED: "success",
  FAILED: "danger",
};

function QcSummary({
  check,
  photoLinks,
}: {
  check: QualityCheckDTO;
  photoLinks: Array<{ path: string; url: string | null }>;
}) {
  return (
    <div className="space-y-5">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item pemeriksaan</TableHead>
            <TableHead>Hasil</TableHead>
            <TableHead>Catatan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {check.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <p className="font-medium">{item.label_snapshot}</p>
                <span className="text-xs text-muted-foreground">
                  {item.is_required_snapshot ? "Wajib" : "Opsional"}
                </span>
              </TableCell>
              <TableCell>
                {item.is_passed === true ? (
                  <Badge variant="success">Lulus</Badge>
                ) : item.is_passed === false ? (
                  <Badge variant="danger">Tidak lulus</Badge>
                ) : (
                  <Badge variant="outline">Belum</Badge>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {item.notes ?? "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div className="space-y-1">
          <dt className="text-muted-foreground">Catatan QC</dt>
          <dd className="whitespace-pre-line">{check.notes ?? "—"}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Laporan kerusakan</dt>
          <dd className="whitespace-pre-line">{check.damage_report ?? "—"}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Laporan noda</dt>
          <dd className="whitespace-pre-line">{check.stain_report ?? "—"}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-muted-foreground">Dokumentasi foto</dt>
          <dd>
            {photoLinks.length === 0 ? (
              "—"
            ) : (
              <ul className="space-y-1">
                {photoLinks.map((photo) => (
                  <li key={photo.path}>
                    {photo.url ? (
                      <a
                        href={photo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {photo.path.split("/").pop()}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">
                        {photo.path.split("/").pop()} (tidak dapat dibuka)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default async function QualityControlOrderPage({ params }: QcPageProps) {
  const { orderId } = await params;
  const context = await requirePagePermission("qc.view");
  const order = await getOrder(orderId, context).catch((error) =>
    handlePageNotFound(error),
  );
  const check = await getQualityCheckByOrder(order.id, context);
  const canPerform = context.permissions.has("qc.perform");

  const photoLinks = check
    ? await Promise.all(
        check.photo_paths.map(async (path) => {
          try {
            const result = await getQcPhotoSignedUrl(path, context);
            return { path, url: result.url };
          } catch {
            return { path, url: null };
          }
        }),
      )
    : [];

  const canEditCheck =
    check !== null &&
    canPerform &&
    check.status !== "PASSED" &&
    order.order_status === "QUALITY_CONTROL";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Quality control ${order.order_number}`}
        description={`${order.customer_name} · Status pesanan: ${ORDER_STATUS_LABELS[order.order_status as OrderStatus]}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/quality-control">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/orders/${order.id}`}>Detail pesanan</Link>
            </Button>
          </>
        }
      />

      {order.order_status !== "QUALITY_CONTROL" ? (
        <Alert variant="info">
          <ClipboardCheck aria-hidden="true" />
          <AlertDescription>
            QC hanya dapat dimulai atau disimpan saat pesanan berada di tahap
            Quality control. Status saat ini:{" "}
            {ORDER_STATUS_LABELS[order.order_status as OrderStatus]}.
          </AlertDescription>
        </Alert>
      ) : null}

      {check === null ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Belum ada pemeriksaan QC</CardTitle>
            <CardDescription>
              Mulai pemeriksaan untuk menyalin checklist template QC aktif ke
              pesanan ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canPerform && order.order_status === "QUALITY_CONTROL" ? (
              <ActionForm
                action={startQualityCheckAction}
                hiddenFields={{ id: order.id }}
                label="Mulai quality control"
                pendingLabel="Menyiapkan..."
                variant="default"
                size="default"
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Pemeriksaan QC dapat dimulai oleh pengguna dengan izin
                melakukan QC saat pesanan berada di tahap Quality control.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Hasil pemeriksaan</CardTitle>
              <Badge variant={QC_BADGE_VARIANT[check.status]}>
                {QC_STATUS_LABELS[check.status] ?? check.status}
              </Badge>
            </div>
            <CardDescription>
              Diperiksa oleh {check.inspector_name ?? "—"}
              {check.inspected_at
                ? ` pada ${formatDateTime(check.inspected_at)}`
                : " (belum disimpan)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canEditCheck ? (
              <QcForm check={check} />
            ) : (
              <QcSummary check={check} photoLinks={photoLinks} />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
