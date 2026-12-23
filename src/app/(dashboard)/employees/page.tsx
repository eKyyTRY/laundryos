import { ArrowRight, Plus, UserCog } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  EMPLOYMENT_STATUSES,
  EMPLOYMENT_STATUS_LABELS,
  ROLE_LABELS,
} from "@/lib/domain/constants";
import { formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import { listEmployees, listRoles } from "@/services/employee.service";

export const metadata: Metadata = {
  title: "Karyawan",
};

type EmployeesPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function EmployeesPage({
  searchParams,
}: EmployeesPageProps) {
  const context = await requirePagePermission("employees.view");
  const search = toSearchRecord(await searchParams);
  const [employees, roles] = await Promise.all([
    listEmployees(search, context),
    listRoles(context),
  ]);
  const canManage = context.permissions.has("employees.manage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Karyawan"
        description="Kelola akun karyawan, role, status aktif, dan riwayat aktivitas."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/employees/new">
                <Plus aria-hidden="true" />
                Tambah karyawan
              </Link>
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="space-y-2 lg:col-span-2">
              <Label htmlFor="search">Cari karyawan</Label>
              <Input
                id="search"
                name="search"
                type="search"
                placeholder="Nama, email, atau telepon"
                defaultValue={search.search ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role_id">Role</Label>
              <Select
                id="role_id"
                name="role_id"
                defaultValue={search.role_id ?? ""}
              >
                <option value="">Semua role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {ROLE_LABELS[role.name] ?? role.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="employment_status">Status kepegawaian</Label>
              <Select
                id="employment_status"
                name="employment_status"
                defaultValue={search.employment_status ?? ""}
              >
                <option value="">Semua status</option>
                {EMPLOYMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {EMPLOYMENT_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="is_active">Akun</Label>
              <div className="flex gap-2">
                <Select
                  id="is_active"
                  name="is_active"
                  defaultValue={search.is_active ?? ""}
                >
                  <option value="">Semua</option>
                  <option value="true">Aktif</option>
                  <option value="false">Nonaktif</option>
                </Select>
                <Button type="submit" variant="outline">
                  Terapkan
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {employees.items.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title="Belum ada karyawan"
          description="Tambahkan akun karyawan untuk admin atau operator."
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status kepegawaian</TableHead>
                <TableHead>Akun</TableHead>
                <TableHead>Dibuat</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.items.map((employee) => (
                <TableRow key={employee.id}>
                  <TableCell className="font-medium">
                    {employee.full_name}
                    {employee.phone ? (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {employee.phone}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {employee.email}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {employee.role_name
                        ? (ROLE_LABELS[employee.role_name] ??
                          employee.role_name)
                        : "—"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {EMPLOYMENT_STATUS_LABELS[employee.employment_status]}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={employee.is_active ? "success" : "secondary"}
                    >
                      {employee.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(employee.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/employees/${employee.id}`}>
                        Detail
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            meta={employees.meta}
            basePath="/employees"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
