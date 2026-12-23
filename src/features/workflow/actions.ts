"use server";

import { revalidatePath } from "next/cache";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/domain/constants";
import { rotateOrderQr, revokeOrderQr } from "@/services/qr.service";
import {
  correctOrderStatus,
  transitionOrderStatus,
} from "@/services/workflow.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateOrder(orderId: string) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/operations");
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
}

export async function transitionOrderStatusAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  const newStatus = field(formData, "new_status");

  try {
    const context = await getApiAuth("workflow.transition");
    await transitionOrderStatus(
      id,
      { new_status: newStatus, notes: field(formData, "notes") },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateOrder(id);
  return {
    status: "success",
    message: `Status pesanan diperbarui menjadi ${ORDER_STATUS_LABELS[newStatus as OrderStatus] ?? newStatus}.`,
  };
}

export async function correctOrderStatusAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  const newStatus = field(formData, "new_status");

  try {
    const context = await getApiAuth("workflow.correct");
    await correctOrderStatus(
      id,
      { new_status: newStatus, reason: field(formData, "reason") },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateOrder(id);
  return {
    status: "success",
    message: `Status pesanan dikoreksi menjadi ${ORDER_STATUS_LABELS[newStatus as OrderStatus] ?? newStatus}.`,
  };
}

export async function rotateQrAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("orders.update");
    await rotateOrderQr(id, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateOrder(id);
  return {
    status: "success",
    message: "QR berhasil dirotasi. QR lama tidak berlaku lagi.",
  };
}

export async function revokeQrAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("orders.correct");
    await revokeOrderQr(id, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateOrder(id);
  return {
    status: "success",
    message: "QR pesanan berhasil dicabut.",
  };
}
