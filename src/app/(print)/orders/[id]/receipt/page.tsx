import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import QRCode from "qrcode";

import { PrintButton } from "@/features/shared/components/print-button";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "@/lib/domain/constants";
import {
  formatCurrency,
  formatDateTime,
  formatWeight,
} from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { formatPhoneForDisplay } from "@/lib/utils/phone";
import { getOrderReceipt } from "@/services/order.service";
import { getBusinessLogoUrl } from "@/services/settings.service";

export const metadata: Metadata = {
  title: "Nota pesanan",
};

type ReceiptPageProps = {
  params: Promise<{ id: string }>;
};

function formatQuantity(value: number, unit: string): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} ${unit}`;
}

export default async function ReceiptPage({ params }: ReceiptPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("orders.view");
  if (!context.permissions.has("payments.view")) {
    forbidden();
  }

  const receipt = await getOrderReceipt(id, context).catch((error) =>
    handlePageNotFound(error),
  );
  const { order, business, payments, net_paid, remaining, qr_payload } =
    receipt;

  const logoUrl = business.showLogo
    ? getBusinessLogoUrl(business.logoPath)
    : null;

  let qrSvg: string | null = null;
  if (business.showQr && qr_payload) {
    try {
      qrSvg = await QRCode.toString(qr_payload, {
        type: "svg",
        margin: 1,
        width: 144,
        errorCorrectionLevel: "M",
      });
    } catch {
      qrSvg = null;
    }
  }

  const hasPendingPayment = payments.some(
    (payment) => payment.verification_status === "PENDING",
  );

  return (
    <div>
      <div className="mx-auto flex max-w-md items-center justify-between gap-2 py-4 print:hidden">
        <Button asChild variant="outline">
          <Link href={`/orders/${order.id}`}>
            <ArrowLeft aria-hidden="true" />
            Kembali
          </Link>
        </Button>
        <PrintButton />
      </div>

      <article
        className={`mx-auto mb-10 w-full ${business.paper === "58mm" ? "max-w-[58mm]" : "max-w-[80mm]"} bg-white p-6 text-sm text-neutral-900 shadow-sm print:mb-0 print:max-w-none print:p-0 print:shadow-none`}
      >
        <header className="border-b border-neutral-200 pb-4">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`Logo ${business.name || "bisnis"}`}
              className="mb-2 h-10 w-auto max-w-32 object-contain"
            />
          ) : null}
          <h1 className="text-lg font-bold tracking-tight">
            {business.name || "LaundryOS"}
          </h1>
          {business.address ? (
            <p className="mt-1 whitespace-pre-line text-xs text-neutral-600">
              {business.address}
            </p>
          ) : null}
          <p className="mt-1 text-xs text-neutral-600">
            {[business.phone, business.email].filter(Boolean).join(" · ")}
          </p>
        </header>

        <section className="mt-4 space-y-1 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Nomor pesanan</span>
            <span className="font-mono font-semibold">{order.order_number}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Tanggal pesanan</span>
            <span>{formatDateTime(order.order_date)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Jatuh tempo</span>
            <span>
              {order.due_date ? formatDateTime(order.due_date) : "—"}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Pelanggan</span>
            <span className="text-right font-medium">
              {order.customer_name}
              {order.customer_phone
                ? ` · ${formatPhoneForDisplay(order.customer_phone)}`
                : ""}
            </span>
          </div>
          {order.estimated_weight !== null || order.actual_weight !== null ? (
            <div className="flex justify-between gap-4">
              <span className="text-neutral-500">Berat</span>
              <span>
                {order.actual_weight !== null
                  ? `${formatWeight(order.actual_weight)} aktual`
                  : `${formatWeight(order.estimated_weight ?? 0)} estimasi`}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Status</span>
            <span>{order.order_status === "CANCELLED" ? "Dibatalkan" : "Aktif"}</span>
          </div>
        </section>

        <table className="mt-4 w-full border-t border-neutral-200 text-xs">
          <thead>
            <tr className="border-b border-neutral-200 text-left text-neutral-500">
              <th className="py-2 font-medium">Layanan</th>
              <th className="py-2 text-right font-medium">Jumlah</th>
              <th className="py-2 text-right font-medium">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-neutral-100">
                <td className="py-2 pr-2">
                  <p className="font-medium">{item.service_name_snapshot}</p>
                  {item.unit_price_snapshot !== null ? (
                    <p className="text-[11px] text-neutral-500">
                      {formatCurrency(item.unit_price_snapshot)} /{" "}
                      {item.pricing_type_snapshot === "PER_KG" ? "kg" : "pcs"}
                    </p>
                  ) : null}
                  {item.notes ? (
                    <p className="text-[11px] text-neutral-500">
                      {item.notes}
                    </p>
                  ) : null}
                </td>
                <td className="py-2 text-right align-top whitespace-nowrap tabular-nums">
                  {formatQuantity(item.quantity, item.unit)}
                </td>
                <td className="py-2 text-right align-top whitespace-nowrap font-medium tabular-nums">
                  {formatCurrency(item.subtotal ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-3 space-y-1.5 border-t border-neutral-200 pt-3 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-neutral-500">Subtotal</span>
            <span className="tabular-nums">
              {formatCurrency(order.subtotal ?? 0)}
            </span>
          </div>
          {(order.discount ?? 0) > 0 ? (
            <div className="flex justify-between gap-4">
              <span className="text-neutral-500">Diskon</span>
              <span className="tabular-nums">
                − {formatCurrency(order.discount ?? 0)}
              </span>
            </div>
          ) : null}
          {(order.additional_charges ?? 0) > 0 ? (
            <div className="flex justify-between gap-4">
              <span className="text-neutral-500">Biaya tambahan</span>
              <span className="tabular-nums">
                + {formatCurrency(order.additional_charges ?? 0)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between gap-4 border-t border-neutral-200 pt-2 text-sm font-bold">
            <span>Total</span>
            <span className="tabular-nums">
              {formatCurrency(order.total_amount ?? 0)}
            </span>
          </div>
        </section>

        <section className="mt-4 border-t border-neutral-200 pt-3 text-xs">
          <h2 className="mb-2 font-semibold">Pembayaran</h2>
          {payments.length === 0 ? (
            <p className="text-neutral-500">Belum ada pembayaran.</p>
          ) : (
            <ul className="space-y-1.5">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex justify-between gap-4"
                >
                  <span>
                    {PAYMENT_METHOD_LABELS[payment.payment_method]}
                    <span className="block text-[11px] text-neutral-500">
                      {payment.payment_number} ·{" "}
                      {VERIFICATION_STATUS_LABELS[payment.verification_status]}
                    </span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatCurrency(payment.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {hasPendingPayment ? (
            <p className="mt-2 text-[11px] text-neutral-500">
              Pembayaran yang menunggu verifikasi belum dihitung sebagai
              pembayaran sah.
            </p>
          ) : null}
          <div className="mt-3 space-y-1 border-t border-neutral-200 pt-2">
            <div className="flex justify-between gap-4">
              <span className="text-neutral-500">
                Sudah dibayar (terverifikasi)
              </span>
              <span className="tabular-nums">{formatCurrency(net_paid)}</span>
            </div>
            <div className="flex justify-between gap-4 font-semibold">
              <span>Sisa tagihan</span>
              <span className="tabular-nums">{formatCurrency(remaining)}</span>
            </div>
            {order.payment_status ? (
              <p className="text-right text-[11px] text-neutral-500">
                Status pembayaran:{" "}
                {PAYMENT_STATUS_LABELS[order.payment_status]}
              </p>
            ) : null}
          </div>
        </section>

        {business.showQr && qrSvg ? (
          <section className="mt-5 flex flex-col items-center gap-1 border-t border-neutral-200 pt-4">
            <div
              role="img"
              aria-label={`Kode QR pesanan ${order.order_number}`}
              className="size-36 [&>svg]:size-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="font-mono text-[11px] text-neutral-600">
              {order.order_number}
            </p>
          </section>
        ) : null}

        <footer className="mt-5 border-t border-neutral-200 pt-3 text-center text-[11px] text-neutral-500">
          <p>
            {business.receiptFooter ||
              "Terima kasih telah menggunakan layanan kami."}
          </p>
          <p className="mt-1">
            Simpan nota ini dan tunjukkan saat pengambilan pesanan.
          </p>
        </footer>
      </article>
    </div>
  );
}
