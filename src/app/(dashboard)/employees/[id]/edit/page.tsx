import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { updateEmployeeAction } from "@/features/employees/actions";
import { EmployeeForm } from "@/features/employees/components/employee-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { handlePageNotFound } from "@/lib/utils/page-error";
import { getEmployee, listRoles } from "@/services/employee.service";

export const metadata: Metadata = {
  title: "Edit karyawan",
};

type EditEmployeePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditEmployeePage({
  params,
}: EditEmployeePageProps) {
  const { id } = await params;
  const context = await requirePagePermission("employees.manage");
  const [employee, roles] = await Promise.all([
    getEmployee(id, context).catch((error) => handlePageNotFound(error)),
    listRoles(context),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${employee.full_name}`}
        description="Perbarui data, role, dan status kepegawaian karyawan."
        actions={
          <Button asChild variant="outline">
            <Link href={`/employees/${employee.id}`}>
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
        }
      />

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Data karyawan</CardTitle>
          <CardDescription>
            Perubahan role dan status tercatat di audit log.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmployeeForm
            action={updateEmployeeAction}
            mode="edit"
            roles={roles}
            defaultValues={{
              id: employee.id,
              full_name: employee.full_name,
              email: employee.email,
              phone: employee.phone ?? "",
              role_id: employee.role_id,
              employment_status: employee.employment_status,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
