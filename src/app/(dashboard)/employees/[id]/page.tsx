import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Pencil,
  Wallet,
  Workflow,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { ActiveStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  resetEmployeePasswordAction,
  setEmployeeStatusAction,
} from "@/features/employees/actions";
import { ActionForm } from "@/features/shared/components/action-form";
import { ReasonActionForm } from "@/features/shared/components/reason-action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import {
  EMPLOYMENT_STATUS_LABELS,
  ROLE_LABELS,
} from "@/lib/domain/constants";
import { formatDateTime } from "@/lib/utils/format";
import { handlePageNotFound } from "@/lib/utils/page-error";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  getEmployee,
  getEmployeeActivity,
} from "@/services/employee.service";

export const metadata: Metadata = {
  title: "Detail karyawan",
};

type EmployeeDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
};

function JsonPreview({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <pre className="max-h-56 overflow-auto rounded-md bg-surface-subtle p-3 text-xs whitespace-pre-wrap break-words text-foreground">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: EmployeeDetailPageProps) {
  const { id } = await params;
  const context = await requirePagePermission("employees.view");
  const search = toSearchRecord(await searchParams);
  const employee = await getEmployee(id, context).catch((error) =>
    handlePageNotFound(error),
  );
  const activity = await getEmployeeActivity(employee.id, search, context);
  const canManage = context.permissions.has("employees.manage");
  const isSelf = employee.id === context.userId;

  return (
    <div className="space-y-6">
      <PageHeader
        title={employee.full_name}
        description={`${employee.email} · ${employee.role_name ? (ROLE_LABELS[employee.role_name] ?? employee.role_name) : "Tanpa role"}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/employees">
                <ArrowLeft aria-hidden="true" />
                Kembali
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href={`/employees/${employee.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit karyawan
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ActiveStatusBadge active={employee.is_active} />
        <Badge variant="outline">
          {EMPLOYMENT_STATUS_LABELS[employee.employment_status]}
        </Badge>
        <Badge variant="secondary">
          {employee.role_name
            ? (ROLE_LABELS[employee.role_name] ?? employee.role_name)
            : "Tanpa role"}
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi karyawan</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4 text-sm">
              <div className="space-y-1">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="text-foreground">{employee.email}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Telepon</dt>
                <dd className="text-foreground">{employee.phone ?? "—"}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Status akun</dt>
                <dd className="text-foreground">
                  {employee.is_active ? "Aktif" : "Nonaktif"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Status kepegawaian</dt>
                <dd className="text-foreground">
                  {EMPLOYMENT_STATUS_LABELS[employee.employment_status]}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Dibuat</dt>
                <dd className="text-foreground">
                  {formatDateTime(employee.created_at)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground">Diperbarui</dt>
                <dd className="text-foreground">
                  {formatDateTime(employee.updated_at)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {canManage ? (
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Kelola akun</CardTitle>
              <CardDescription>
                Perubahan status dan reset password tercatat di audit log.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">
                  Status akun
                </h3>
                {employee.is_active ? (
                  isSelf ? (
                    <p className="text-sm text-muted-foreground">
                      Anda tidak dapat menonaktifkan akun sendiri.
                    </p>
                  ) : (
                    <ReasonActionForm
                      action={setEmployeeStatusAction}
                      hiddenFields={{
                        id: employee.id,
                        is_active: "false",
                      }}
                      fieldLabel="Alasan penonaktifan (opsional)"
                      label="Nonaktifkan akun"
                      pendingLabel="Menonaktifkan..."
                      variant="destructive"
                      confirmMessage="Nonaktifkan akun karyawan ini? Karyawan tidak akan dapat login."
                    />
                  )
                ) : (
                  <ReasonActionForm
                    action={setEmployeeStatusAction}
                    hiddenFields={{ id: employee.id, is_active: "true" }}
                    fieldLabel="Alasan pengaktifan (opsional)"
                    label="Aktifkan akun"
                    pendingLabel="Mengaktifkan..."
                    variant="default"
                  />
                )}
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-foreground">
                  Reset password
                </h3>
                <p className="text-sm text-muted-foreground">
                  Kirim tautan reset password ke email karyawan. Owner tidak
                  dapat melihat password karyawan.
                </p>
                <ActionForm
                  action={resetEmployeePasswordAction}
                  hiddenFields={{ id: employee.id }}
                  label="Kirim tautan reset password"
                  pendingLabel="Mengirim..."
                  confirmMessage={`Kirim tautan reset password ke ${employee.email}?`}
                  className="pt-2"
                />
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ringkasan aktivitas</CardTitle>
          <CardDescription>
            Rekap pekerjaan karyawan pada periode filter di bawah.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form className="grid gap-4 sm:grid-cols-3 sm:items-end">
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
            <div className="flex gap-2">
              <Button type="submit" variant="outline">
                Terapkan
              </Button>
              <Button asChild variant="ghost">
                <Link href={`/employees/${employee.id}`}>Reset</Link>
              </Button>
            </div>
          </form>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Pesanan diterima"
              value={String(activity.summary.orders_received)}
              icon={ClipboardList}
            />
            <StatCard
              label="Perubahan status"
              value={String(activity.summary.status_changes)}
              icon={Workflow}
            />
            <StatCard
              label="Pesanan selesai"
              value={String(activity.summary.completed_orders)}
              icon={CheckCircle2}
            />
            <StatCard
              label="Pemeriksaan QC"
              value={String(activity.summary.qc_submissions)}
              icon={ClipboardCheck}
            />
            <StatCard
              label="Pembayaran diverifikasi"
              value={String(activity.summary.payments_verified)}
              icon={Wallet}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat aktivitas</CardTitle>
          <CardDescription>
            Diambil dari audit log untuk karyawan ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {activity.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada aktivitas pada periode ini.
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Entitas</TableHead>
                    <TableHead>Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {formatDateTime(item.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {item.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium">{item.entity_type}</span>
                        {item.entity_id ? (
                          <span className="block font-mono text-xs text-muted-foreground">
                            {item.entity_id}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <details className="text-sm">
                          <summary className="cursor-pointer text-primary">
                            Lihat detail
                          </summary>
                          <div className="mt-2 grid gap-3 lg:grid-cols-2">
                            <div>
                              <p className="mb-1 text-xs font-medium text-muted-foreground">
                                Nilai lama
                              </p>
                              <JsonPreview value={item.old_values} />
                            </div>
                            <div>
                              <p className="mb-1 text-xs font-medium text-muted-foreground">
                                Nilai baru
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
                meta={activity.meta}
                basePath={`/employees/${employee.id}`}
                searchParams={search}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
