import {
  ArrowLeft,
  Ban,
  ClipboardCheck,
  History,
  Pencil,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Wallet,
  Workflow,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";

import { PageHeader } from "@/components/shared/page-header";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  PricingTypeBadge,
  VerificationStatusBadge,
} from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import {
  cancelOrderAction,
  recalculateOrderAction,
} from "@/features/orders/actions";
import {
  rejectPaymentAction,
  verifyPaymentAction,
} from "@/features/finance/actions";
import { PaymentForm } from "@/features/finance/components/payment-form";
import { ReversePaymentForm } from "@/features/finance/components/reverse-payment-form";
import { ReasonActionForm } from "@/features/shared/components/reason-action-form";
import { ActionForm } from "@/features/shared/components/action-form";
import { StatusCorrectionForm } from "@/features/workflow/components/status-correction-form";
import {
  rotateQrAction,
  revokeQrAction,
  transitionOrderStatusAction,
} from "@/features/workflow/actions";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  QC_STATUS_LABELS,
} from "@/lib/domain/constants";
import {
  formatCurrency,
  formatDateTime,
  formatWeight,
} from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { formatPhoneForDisplay } from "@/lib/utils/phone";
import { getOrder } from "@/services/order.service";
import { getQualityCheckByOrder } from "@/services/quality-control.service";
import { listOrderPayments } from "@/services/payment.service";

export const metadata: Metadata = {
  title: "Detail pesanan",
};

type OrderDetailPageProps = {
  params: Promise<{ id: string }>;
};

function formatQuantity(value: number, unit: string): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} ${unit}`;
}

export default async function OrderDetailPage({
  params,
}: OrderDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("orders.view");
  const order = await getOrder(id, context).catch((error) =>
    handlePageNotFound(error),
  );

  const canViewFinancials = context.permissions.has("payments.view");
  const canViewCustomer = context.permissions.has("customers.view");
  const canEdit =
    order.order_status !== "CANCELLED" &&
    (order.order_status === "RECEIVED"
      ? context.permissions.has("orders.update")
      : context.permissions.has("orders.correct"));
  const canCancel =
    context.permissions.has("orders.cancel") &&
    order.order_status !== "COMPLETED" &&
    order.order_status !== "CANCELLED";
  const canRecalculate =
    context.permissions.has("orders.recalculate") &&
    order.order_status !== "CANCELLED";
  const workflowStatus =
    order.order_status === "CANCELLED" ? null : order.order_status;
  const nextStatus = workflowStatus ? NEXT_ORDER_STATUS[workflowStatus] : null;
  const canTransition =
    context.permissions.has("workflow.transition") && nextStatus !== null;
  const canCorrectStatus =
    context.permissions.has("workflow.correct") && workflowStatus !== null;
  const canRotateQr =
    context.permissions.has("orders.update") && order.has_active_qr;
  const canRevokeQr =
    context.permissions.has("orders.correct") && order.has_active_qr;
  const canViewQc = context.permissions.has("qc.view");
  const qualityCheck = canViewQc
    ? await getQualityCheckByOrder(order.id, context)
    : null;
  const showQcLink =
    canViewQc &&
    (order.order_status === "QUALITY_CONTROL" || qualityCheck !== null);
  const hasKgItem = order.items.some(
    (item) => item.pricing_type_snapshot === "PER_KG",
  );
  const canManagePayments = context.permissions.has("payments.manage");
  const canVerifyPayments = context.permissions.has("payments.verify");
  const canReversePayments = context.permissions.has("payments.reverse");
  const payments = canViewFinancials
    ? await listOrderPayments(order.id, context)
    : [];
  const netPaid = payments
    .filter((payment) => payment.verification_status === "VERIFIED")
    .reduce(
      (total, payment) => total + payment.amount - payment.reversed_amount,
      0,
    );
  const pendingAmount = payments
    .filter((payment) => payment.verification_status === "PENDING")
    .reduce((total, payment) => total + payment.amount, 0);
  const remaining = Math.max((order.total_amount ?? 0) - netPaid, 0);
  const paymentFormKey = randomUUID();
  const reverseKeys = new Map(
    payments.map((payment) => [payment.id, randomUUID()]),
  );
  const history = [...order.history].reverse();

  return (
    <div className="space-y-6">
      <PageHeader
        title={order.order_number}
        description={`${order.customer_name} · ${formatDateTime(order.order_date)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/orders">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canViewFinancials ? (
              <Button asChild variant="outline">
                <Link href={`/orders/${order.id}/receipt`}>
                  <Printer aria-hidden="true" />
                  Cetak nota
                </Link>
              </Button>
            ) : null}
            {canEdit ? (
              <Button asChild>
                <Link href={`/orders/${order.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit pesanan
                </Link>
              </Button>
            ) : null}
            {showQcLink ? (
              <Button asChild variant="outline">
                <Link href={`/quality-control/${order.id}`}>
                  <ClipboardCheck aria-hidden="true" />
                  {order.order_status === "QUALITY_CONTROL"
                    ? "Periksa QC"
                    : "Lihat QC"}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.order_status} />
        {canViewFinancials && order.payment_status ? (
          <PaymentStatusBadge status={order.payment_status} />
        ) : null}
        {qualityCheck ? (
          <Badge
            variant={
              qualityCheck.status === "PASSED"
                ? "success"
                : qualityCheck.status === "FAILED"
                  ? "danger"
                  : "secondary"
            }
          >
            QC: {QC_STATUS_LABELS[qualityCheck.status]}
          </Badge>
        ) : null}
      </div>

      {order.order_status === "CANCELLED" ? (
        <Alert variant="destructive">
          <Ban aria-hidden="true" />
          <AlertDescription>
            Pesanan dibatalkan
            {order.cancelled_at
              ? ` pada ${formatDateTime(order.cancelled_at)}`
              : ""}
            . Alasan: {order.cancellation_reason ?? "—"}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi pesanan</CardTitle>
            <CardDescription>
              Data pelanggan, jadwal, dan catatan pesanan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Pelanggan</dt>
                <dd className="font-medium text-foreground">
                  {canViewCustomer ? (
                    <Link
                      href={`/customers/${order.customer_id}`}
                      className="text-primary hover:underline"
                    >
                      {order.customer_name}
                    </Link>
                  ) : (
                    order.customer_name
                  )}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {formatPhoneForDisplay(order.customer_phone)}
                  </span>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Tanggal pesanan</dt>
                <dd className="text-foreground">
                  {formatDateTime(order.order_date)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Jatuh tempo</dt>
                <dd className="text-foreground">
                  {order.due_date ? formatDateTime(order.due_date) : "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Diterima oleh</dt>
                <dd className="text-foreground">
                  {order.received_by_name ?? "—"}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <dt className="text-muted-foreground">Berat estimasi</dt>
                  <dd className="text-foreground">
                    {order.estimated_weight !== null
                      ? formatWeight(order.estimated_weight)
                      : "—"}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-muted-foreground">Berat aktual</dt>
                  <dd className="text-foreground">
                    {order.actual_weight !== null
                      ? formatWeight(order.actual_weight)
                      : "—"}
                  </dd>
                </div>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Catatan pesanan</dt>
                <dd className="whitespace-pre-line text-foreground">
                  {order.notes ?? "—"}
                </dd>
              </div>
              {order.internal_notes ? (
                <div className="space-y-1">
                  <dt className="text-muted-foreground">Catatan internal</dt>
                  <dd className="whitespace-pre-line text-foreground">
                    {order.internal_notes}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Item pesanan</CardTitle>
            <CardDescription>
              Nama, tipe harga, dan harga layanan adalah snapshot saat pesanan
              dibuat.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Layanan</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  {canViewFinancials ? (
                    <>
                      <TableHead className="text-right">Harga satuan</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                    </>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="font-medium">
                        {item.service_name_snapshot}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <PricingTypeBadge
                          type={item.pricing_type_snapshot}
                        />
                        {item.notes ? (
                          <span className="text-xs text-muted-foreground">
                            {item.notes}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatQuantity(item.quantity, item.unit)}
                    </TableCell>
                    {canViewFinancials ? (
                      <>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">
                          {item.unit_price_snapshot !== null
                            ? formatCurrency(item.unit_price_snapshot)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                          {item.subtotal !== null
                            ? formatCurrency(item.subtotal)
                            : "—"}
                        </TableCell>
                      </>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {canViewFinancials ? (
              <dl className="ml-auto max-w-sm space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="tabular-nums">
                    {formatCurrency(order.subtotal ?? 0)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Diskon</dt>
                  <dd className="tabular-nums">
                    − {formatCurrency(order.discount ?? 0)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Biaya tambahan</dt>
                  <dd className="tabular-nums">
                    + {formatCurrency(order.additional_charges ?? 0)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">
                    {formatCurrency(order.total_amount ?? 0)}
                  </dd>
                </div>
              </dl>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {canViewFinancials ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet aria-hidden="true" className="size-4" />
              Pembayaran
            </CardTitle>
            <CardDescription>
              Pembayaran terverifikasi dihitung sebagai uang masuk. Pembayaran
              digital menunggu verifikasi dan tidak dihitung sebelum
              diverifikasi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-4">
              <div className="rounded-lg border border-border p-3">
                <dt className="text-muted-foreground">Total tagihan</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {formatCurrency(order.total_amount ?? 0)}
                </dd>
              </div>
              <div className="rounded-lg border border-border p-3">
                <dt className="text-muted-foreground">Terbayar bersih</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {formatCurrency(netPaid)}
                </dd>
              </div>
              <div className="rounded-lg border border-border p-3">
                <dt className="text-muted-foreground">
                  Menunggu verifikasi
                </dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {formatCurrency(pendingAmount)}
                </dd>
              </div>
              <div className="rounded-lg border border-border p-3">
                <dt className="text-muted-foreground">Sisa tagihan</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {formatCurrency(remaining)}
                </dd>
              </div>
            </dl>

            {payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada pembayaran untuk pesanan ini.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nomor</TableHead>
                    <TableHead>Metode</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Referensi / catatan</TableHead>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => {
                    const reversable = payment.amount - payment.reversed_amount;
                    return (
                      <TableRow key={payment.id}>
                        <TableCell className="font-medium">
                          {payment.payment_number}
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
                        <TableCell className="max-w-48 text-xs text-muted-foreground">
                          {payment.reference_number ?? "—"}
                          {payment.notes ? (
                            <span className="block">{payment.notes}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {formatDateTime(
                            payment.received_at ?? payment.created_at,
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-2">
                            {payment.verification_status === "PENDING" &&
                            canVerifyPayments ? (
                              <>
                                <ActionForm
                                  action={verifyPaymentAction}
                                  hiddenFields={{
                                    id: payment.id,
                                    order_id: order.id,
                                  }}
                                  label="Verifikasi"
                                  pendingLabel="Memverifikasi..."
                                />
                                <details>
                                  <summary className="cursor-pointer text-xs text-muted-foreground">
                                    Tolak pembayaran
                                  </summary>
                                  <div className="mt-2 min-w-60">
                                    <ReasonActionForm
                                      action={rejectPaymentAction}
                                      hiddenFields={{
                                        id: payment.id,
                                        order_id: order.id,
                                      }}
                                      fieldLabel="Alasan penolakan"
                                      placeholder="cth. Dana tidak masuk"
                                      required
                                      label="Tolak"
                                      pendingLabel="Menolak..."
                                      variant="destructive"
                                    />
                                  </div>
                                </details>
                              </>
                            ) : null}
                            {payment.verification_status === "VERIFIED" &&
                            canReversePayments &&
                            reversable > 0 ? (
                              <details>
                                <summary className="cursor-pointer text-xs text-muted-foreground">
                                  Reversal
                                </summary>
                                <div className="mt-2 min-w-64">
                                  <ReversePaymentForm
                                    paymentId={payment.id}
                                    orderId={order.id}
                                    paymentNumber={payment.payment_number}
                                    maxAmount={reversable}
                                    idempotencyKey={
                                      reverseKeys.get(payment.id) ?? randomUUID()
                                    }
                                  />
                                </div>
                              </details>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}

            {canManagePayments &&
            order.order_status !== "CANCELLED" &&
            remaining > 0 ? (
              <div className="rounded-lg border border-border p-4">
                <h3 className="mb-3 text-sm font-semibold text-foreground">
                  Catat pembayaran
                </h3>
                <PaymentForm
                  orderId={order.id}
                  remaining={remaining}
                  idempotencyKey={paymentFormKey}
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {canTransition ||
      canCorrectStatus ||
      canRotateQr ||
      canRevokeQr ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {canTransition && nextStatus ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Workflow aria-hidden="true" className="size-4" />
                  Alur produksi
                </CardTitle>
                <CardDescription>
                  Status saat ini:{" "}
                  {workflowStatus
                    ? ORDER_STATUS_LABELS[workflowStatus]
                    : "—"}
                  . Transisi normal berikutnya:{" "}
                  {ORDER_STATUS_LABELS[nextStatus]}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <ReasonActionForm
                  action={transitionOrderStatusAction}
                  hiddenFields={{ id: order.id, new_status: nextStatus }}
                  fieldName="notes"
                  fieldLabel="Catatan (opsional)"
                  placeholder="cth. Proses selesai dan lolos pemeriksaan"
                  label={`Lanjut ke ${ORDER_STATUS_LABELS[nextStatus]}`}
                  pendingLabel="Memperbarui status..."
                />
                {order.order_status === "RECEIVED" && hasKgItem ? (
                  <p className="text-xs text-muted-foreground">
                    Pesanan kiloan memerlukan berat aktual sebelum masuk
                    tahap sortir.
                  </p>
                ) : null}
                {nextStatus === "PACKAGING" ? (
                  <p className="text-xs text-muted-foreground">
                    Quality control harus berstatus lulus sebelum pesanan
                    dapat dikemas.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canCorrectStatus && workflowStatus ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert aria-hidden="true" className="size-4" />
                  Koreksi status
                </CardTitle>
                <CardDescription>
                  Koreksi status di luar alur normal wajib beralasan dan
                  tercatat di audit log.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StatusCorrectionForm
                  orderId={order.id}
                  currentStatus={workflowStatus}
                />
              </CardContent>
            </Card>
          ) : null}

          {canRotateQr || canRevokeQr ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode aria-hidden="true" className="size-4" />
                  QR pesanan
                </CardTitle>
                <CardDescription>
                  QR lama tidak berlaku lagi setelah dirotasi atau dicabut.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-start gap-3">
                {canRotateQr ? (
                  <ActionForm
                    action={rotateQrAction}
                    hiddenFields={{ id: order.id }}
                    label="Rotasi QR"
                    pendingLabel="Merotasi..."
                    confirmMessage="Rotasi QR pesanan ini? QR lama tidak akan berlaku lagi."
                  />
                ) : null}
                {canRevokeQr ? (
                  <ActionForm
                    action={revokeQrAction}
                    hiddenFields={{ id: order.id }}
                    label="Cabut QR"
                    pendingLabel="Mencabut..."
                    variant="destructive"
                    confirmMessage="Cabut QR pesanan ini? QR tidak dapat digunakan lagi."
                  />
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {canCancel || canRecalculate ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {canRecalculate ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <RefreshCw aria-hidden="true" className="size-4" />
                  Hitung ulang total
                </CardTitle>
                <CardDescription>
                  Total dihitung ulang dari berat aktual atau estimasi dan
                  harga snapshot item.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReasonActionForm
                  action={recalculateOrderAction}
                  hiddenFields={{ id: order.id }}
                  fieldLabel="Alasan (opsional)"
                  placeholder="cth. Berat aktual sudah ditimbang ulang"
                  label="Hitung ulang total"
                  pendingLabel="Menghitung ulang..."
                />
              </CardContent>
            </Card>
          ) : null}

          {canCancel ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Ban aria-hidden="true" className="size-4" />
                  Batalkan pesanan
                </CardTitle>
                <CardDescription>
                  Pembatalan wajib beralasan dan tercatat di riwayat status.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReasonActionForm
                  action={cancelOrderAction}
                  hiddenFields={{ id: order.id }}
                  fieldLabel="Alasan pembatalan"
                  placeholder="cth. Pelanggan membatalkan pesanan"
                  required
                  label="Batalkan pesanan"
                  pendingLabel="Membatalkan..."
                  variant="destructive"
                  confirmMessage="Batalkan pesanan ini? Pesanan yang dibatalkan tidak dapat diproses lagi."
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History aria-hidden="true" className="size-4" />
            Riwayat status
          </CardTitle>
          <CardDescription>
            Setiap perubahan status tercatat dengan aktor dan waktu.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada riwayat status.
            </p>
          ) : (
            <ol className="space-y-4">
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1 border-b border-border pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <OrderStatusBadge status={entry.new_status} />
                      {entry.previous_status ? (
                        <span className="text-xs text-muted-foreground">
                          dari {ORDER_STATUS_LABELS[entry.previous_status]}
                        </span>
                      ) : null}
                    </div>
                    {entry.notes ? (
                      <p className="text-sm text-muted-foreground">
                        {entry.notes}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      Oleh {entry.changed_by_name ?? "Sistem"}
                    </p>
                  </div>
                  <time className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(entry.changed_at)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
