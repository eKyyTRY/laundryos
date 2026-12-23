"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  createEmployee,
  resetEmployeePassword,
  setEmployeeStatus,
  updateEmployee,
} from "@/services/employee.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateEmployees(id?: string) {
  revalidatePath("/employees");
  if (id) revalidatePath(`/employees/${id}`);
}

export async function createEmployeeAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  let employeeId: string;
  try {
    const context = await getApiAuth("employees.manage");
    const employee = await createEmployee(
      {
        email: field(formData, "email"),
        full_name: field(formData, "full_name"),
        phone: field(formData, "phone"),
        role_id: field(formData, "role_id"),
      },
      context,
    );
    employeeId = employee.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateEmployees(employeeId);
  redirect(`/employees/${employeeId}`);
}

export async function updateEmployeeAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  try {
    const context = await getApiAuth("employees.manage");
    await updateEmployee(
      id,
      {
        full_name: field(formData, "full_name"),
        phone: field(formData, "phone"),
        role_id: field(formData, "role_id"),
        employment_status: field(formData, "employment_status"),
        reason: field(formData, "reason"),
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateEmployees(id);
  redirect(`/employees/${id}`);
}

export async function setEmployeeStatusAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  const isActive = field(formData, "is_active") === "true";

  try {
    const context = await getApiAuth("employees.manage");
    const employee = await setEmployeeStatus(
      id,
      { is_active: isActive, reason: field(formData, "reason") },
      context,
    );
    revalidateEmployees(id);
    return {
      status: "success",
      message: employee.is_active
        ? "Akun karyawan berhasil diaktifkan."
        : "Akun karyawan berhasil dinonaktifkan.",
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function resetEmployeePasswordAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  try {
    const context = await getApiAuth("employees.manage");
    await resetEmployeePassword(id, context);
    return {
      status: "success",
      message: "Tautan reset password telah dikirim ke email karyawan.",
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}
