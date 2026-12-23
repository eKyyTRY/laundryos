import { ArrowLeft, Ban, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { ExpenseStatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cancelExpenseAction } from "@/features/finance/actions";
import { ReasonActionForm } from "@/features/shared/components/reason-action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getExpense } from "@/services/expense.service";

export const metadata: Metadata = {
  title: "Detail pengeluaran",
};

type ExpenseDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ExpenseDetailPage({
  params,
}: ExpenseDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("expenses.view");
  const expense = await getExpense(id, context).catch((error) =>
    handlePageNotFound(error),
  );
  const canManage = context.permissions.has("expenses.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title={expense.description}
        description={`${formatDate(expense.expense_date)} · ${formatCurrency(expense.amount)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/finance/expenses">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage && expense.status === "ACTIVE" ? (
              <Button asChild>
                <Link href={`/finance/expenses/${expense.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ExpenseStatusBadge status={expense.status} />
      </div>

      {expense.status === "CANCELLED" ? (
        <Alert variant="destructive">
          <Ban aria-hidden="true" />
          <AlertDescription>
            Pengeluaran dibatalkan
            {expense.cancelled_at
              ? ` pada ${formatDateTime(expense.cancelled_at)}`
              : ""}
            . Alasan: {expense.cancellation_reason ?? "—"}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Informasi pengeluaran</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Kategori</dt>
                <dd className="font-medium text-foreground">
                  {expense.category_name ?? "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Nominal</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatCurrency(expense.amount)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Tanggal pengeluaran</dt>
                <dd className="text-foreground">
                  {formatDate(expense.expense_date)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Metode pembayaran</dt>
                <dd className="text-foreground">
                  {expense.payment_method
                    ? PAYMENT_METHOD_LABELS[expense.payment_method]
                    : "—"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Dicatat oleh</dt>
                <dd className="text-foreground">
                  {expense.created_by_name ?? "—"} ·{" "}
                  {formatDateTime(expense.created_at)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Deskripsi</dt>
                <dd className="whitespace-pre-line text-foreground">
                  {expense.description}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {canManage && expense.status === "ACTIVE" ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Ban aria-hidden="true" className="size-4" />
                Batalkan pengeluaran
              </CardTitle>
              <CardDescription>
                Pengeluaran tidak dihapus. Pembatalan wajib beralasan dan
                tercatat di audit log.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReasonActionForm
                action={cancelExpenseAction}
                hiddenFields={{ id: expense.id }}
                fieldLabel="Alasan pembatalan"
                placeholder="cth. Salah input nominal"
                required
                label="Batalkan pengeluaran"
                pendingLabel="Membatalkan..."
                variant="destructive"
                confirmMessage="Batalkan pengeluaran ini? Data tetap tersimpan dengan status dibatalkan."
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
