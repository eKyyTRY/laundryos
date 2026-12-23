"use server";

import { revalidatePath } from "next/cache";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/notification.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function markNotificationReadAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  try {
    const context = await getApiAuth("notifications.view");
    await markNotificationRead(field(formData, "id"), context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/notifications");
  return { status: "success", message: "Notifikasi ditandai sudah dibaca." };
}

export async function markAllNotificationsReadAction(): Promise<FormActionState> {
  let updated = 0;
  try {
    const context = await getApiAuth("notifications.view");
    const result = await markAllNotificationsRead(context);
    updated = result.updated;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/notifications");
  return {
    status: "success",
    message:
      updated > 0
        ? `${updated} notifikasi ditandai sudah dibaca.`
        : "Tidak ada notifikasi belum dibaca.",
  };
}
