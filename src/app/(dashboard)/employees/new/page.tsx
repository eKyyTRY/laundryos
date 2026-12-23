import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createEmployeeAction } from "@/features/employees/actions";
import { EmployeeForm } from "@/features/employees/components/employee-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { listRoles } from "@/services/employee.service";

export const metadata: Metadata = {
  title: "Tambah karyawan",
};

export default async function NewEmployeePage() {
  const context = await requirePagePermission("employees.manage");
  const roles = await listRoles(context);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah karyawan"
        description="Buat akun login karyawan dan tetapkan role-nya."
        actions={
          <Button asChild variant="outline">
            <Link href="/employees">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Alert variant="info">
        <AlertDescription>
          Karyawan tidak menerima password default. Mereka akan menetapkan
          password sendiri melalui tautan reset password.
        </AlertDescription>
      </Alert>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Data karyawan</CardTitle>
          <CardDescription>
            Hanya OWNER yang dapat membuat akun dan menetapkan role.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmployeeForm
            action={createEmployeeAction}
            mode="create"
            roles={roles}
          />
        </CardContent>
      </Card>
    </div>
  );
}
