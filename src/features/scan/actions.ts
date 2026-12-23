"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import { resolveQr } from "@/services/qr.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function resolveQrAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  let orderId: string;

  try {
    const context = await getApiAuth("qr.scan");
    const order = await resolveQr(field(formData, "token"), context);
    orderId = order.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath(`/orders/${orderId}`);
  redirect(`/orders/${orderId}`);
}
