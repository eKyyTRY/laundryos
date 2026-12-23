"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  createCustomer,
  setCustomerStatus,
  updateCustomer,
} from "@/services/customer.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createCustomerAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  let customerId: string;

  try {
    const context = await getApiAuth("customers.manage");
    const customer = await createCustomer(
      {
        name: field(formData, "name"),
        phone: field(formData, "phone"),
        address: field(formData, "address"),
        notes: field(formData, "notes"),
      },
      context,
    );
    customerId = customer.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/customers");
  redirect(`/customers/${customerId}`);
}

export async function updateCustomerAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("customers.manage");
    await updateCustomer(
      id,
      {
        name: field(formData, "name"),
        phone: field(formData, "phone"),
        address: field(formData, "address"),
        notes: field(formData, "notes"),
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  redirect(`/customers/${id}`);
}

export async function setCustomerStatusAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  const isActive = field(formData, "is_active") === "true";

  try {
    const context = await getApiAuth("customers.manage");
    await setCustomerStatus(id, isActive, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  return {
    status: "success",
    message: isActive
      ? "Pelanggan berhasil diaktifkan."
      : "Pelanggan berhasil dinonaktifkan.",
  };
}
