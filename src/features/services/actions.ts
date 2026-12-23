"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  createService,
  setServiceStatus,
  updateService,
} from "@/services/service-catalog.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createServiceAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  let serviceId: string;

  try {
    const context = await getApiAuth("services.manage");
    const service = await createService(
      {
        name: field(formData, "name"),
        description: field(formData, "description"),
        category: field(formData, "category"),
        pricing_type: field(formData, "pricing_type"),
        current_price: field(formData, "current_price"),
        minimum_quantity: field(formData, "minimum_quantity"),
        estimated_duration_hours: field(formData, "estimated_duration_hours"),
      },
      context,
    );
    serviceId = service.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/services");
  redirect(`/services/${serviceId}`);
}

export async function updateServiceAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("services.manage");
    await updateService(
      id,
      {
        name: field(formData, "name"),
        description: field(formData, "description"),
        category: field(formData, "category"),
        pricing_type: field(formData, "pricing_type"),
        current_price: field(formData, "current_price"),
        minimum_quantity: field(formData, "minimum_quantity"),
        estimated_duration_hours: field(formData, "estimated_duration_hours"),
        reason: field(formData, "reason"),
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/services");
  revalidatePath(`/services/${id}`);
  redirect(`/services/${id}`);
}

export async function setServiceStatusAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  const isActive = field(formData, "is_active") === "true";

  try {
    const context = await getApiAuth("services.manage");
    await setServiceStatus(id, isActive, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/services");
  revalidatePath(`/services/${id}`);
  return {
    status: "success",
    message: isActive
      ? "Layanan berhasil diaktifkan."
      : "Layanan berhasil dinonaktifkan.",
  };
}
