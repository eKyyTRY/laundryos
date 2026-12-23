"use server";

import { revalidatePath } from "next/cache";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  removeBusinessLogo,
  updateSettings,
  uploadBusinessLogo,
} from "@/services/settings.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function numberField(formData: FormData, key: string): number {
  const value = field(formData, key).trim();
  return value === "" ? Number.NaN : Number(value);
}

function checkboxField(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true";
}

export async function updateSettingsAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  try {
    const context = await getApiAuth("settings.manage");
    const templateId = field(formData, "qc_default_template_id").trim();
    await updateSettings(
      {
        settings: {
          "business.name": field(formData, "business_name"),
          "business.address": field(formData, "business_address"),
          "business.phone": field(formData, "business_phone"),
          "business.email": field(formData, "business_email"),
          "order.number_format": field(formData, "order_number_format"),
          "order.default_due_hours": numberField(
            formData,
            "order_default_due_hours",
          ),
          "notifications.due_soon_hours": numberField(
            formData,
            "notifications_due_soon_hours",
          ),
          "qc.default_template_id": templateId || null,
          "receipt.format": {
            paper: field(formData, "receipt_paper"),
            show_logo: checkboxField(formData, "receipt_show_logo"),
            show_qr: checkboxField(formData, "receipt_show_qr"),
            footer: field(formData, "receipt_footer"),
          },
        },
        reason: field(formData, "reason"),
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath("/orders");
  revalidatePath("/reports");
  return {
    status: "success",
    message: "Pengaturan bisnis berhasil disimpan.",
  };
}

export async function uploadLogoAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  try {
    const context = await getApiAuth("settings.manage");
    await uploadBusinessLogo(formData.get("file"), context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/settings");
  revalidatePath("/orders");
  return { status: "success", message: "Logo bisnis berhasil diunggah." };
}

export async function removeLogoAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  void formData;
  try {
    const context = await getApiAuth("settings.manage");
    await removeBusinessLogo(context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/settings");
  revalidatePath("/orders");
  return { status: "success", message: "Logo bisnis berhasil dihapus." };
}
