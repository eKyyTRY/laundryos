"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  saveQcTemplate,
  startQualityCheck,
  submitQualityCheck,
} from "@/services/quality-control.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseJson(formData: FormData, key: string): unknown {
  const raw = field(formData, key);
  if (!raw) return [];
  return JSON.parse(raw) as unknown;
}

export async function startQualityCheckAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const orderId = field(formData, "id");

  try {
    const context = await getApiAuth("qc.perform");
    await startQualityCheck(orderId, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/quality-control");
  revalidatePath(`/quality-control/${orderId}`);
  revalidatePath(`/orders/${orderId}`);
  redirect(`/quality-control/${orderId}`);
}

export async function submitQualityCheckAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const checkId = field(formData, "id");

  let status: string;
  try {
    const context = await getApiAuth("qc.perform");
    let items: unknown;
    let photoPaths: unknown;
    try {
      items = parseJson(formData, "items");
      photoPaths = parseJson(formData, "photo_paths");
    } catch {
      return {
        status: "error",
        message: "Data item QC tidak valid.",
      };
    }
    const check = await submitQualityCheck(
      checkId,
      {
        items,
        notes: field(formData, "notes"),
        damage_report: field(formData, "damage_report"),
        stain_report: field(formData, "stain_report"),
        photo_paths: photoPaths,
      },
      context,
    );
    status = check.status;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/quality-control");
  revalidatePath(`/quality-control/${checkId}`);
  return {
    status: "success",
    message:
      status === "PASSED"
        ? "Quality control lulus. Pesanan siap dilanjutkan ke pengemasan."
        : "Quality control gagal dan tercatat. Perbaiki temuan lalu periksa ulang.",
  };
}

export async function saveQcTemplateAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const templateId = field(formData, "id");

  try {
    const context = await getApiAuth("settings.manage");
    let items: unknown;
    try {
      items = parseJson(formData, "items");
    } catch {
      return {
        status: "error",
        message: "Data item template tidak valid.",
      };
    }
    await saveQcTemplate(
      {
        template_id: templateId || undefined,
        name: field(formData, "name"),
        service_id: field(formData, "service_id") || undefined,
        is_active: field(formData, "is_active") === "true",
        items,
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/quality-control/templates");
  redirect("/quality-control/templates");
}
