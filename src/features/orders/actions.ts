"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import { formatCurrency } from "@/lib/utils/format";
import {
  cancelOrder,
  createOrder,
  recalculateOrder,
  updateOrder,
} from "@/services/order.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseItems(formData: FormData): unknown {
  const raw = field(formData, "items");
  if (!raw) return [];
  return JSON.parse(raw) as unknown;
}

export async function createOrderAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  let orderId: string;

  try {
    const context = await getApiAuth("orders.create");
    const items = parseItems(formData);
    const order = await createOrder(
      {
        customer_id: field(formData, "customer_id"),
        order_date: field(formData, "order_date"),
        due_date: field(formData, "due_date"),
        estimated_weight: field(formData, "estimated_weight"),
        actual_weight: field(formData, "actual_weight"),
        discount: field(formData, "discount"),
        additional_charges: field(formData, "additional_charges"),
        notes: field(formData, "notes"),
        internal_notes: field(formData, "internal_notes"),
        items,
      },
      field(formData, "idempotency_key"),
      context,
    );
    orderId = order.id;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        status: "error",
        message: "Data item pesanan tidak valid.",
      };
    }
    return toFormErrorState(error);
  }

  revalidatePath("/orders");
  revalidatePath("/dashboard");
  redirect(`/orders/${orderId}`);
}

export async function updateOrderAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("orders.view");
    const items = parseItems(formData);
    await updateOrder(
      id,
      {
        customer_id: field(formData, "customer_id"),
        order_date: field(formData, "order_date"),
        due_date: field(formData, "due_date"),
        estimated_weight: field(formData, "estimated_weight"),
        actual_weight: field(formData, "actual_weight"),
        discount: field(formData, "discount"),
        additional_charges: field(formData, "additional_charges"),
        notes: field(formData, "notes"),
        internal_notes: field(formData, "internal_notes"),
        reason: field(formData, "reason"),
        items,
      },
      context,
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        status: "error",
        message: "Data item pesanan tidak valid.",
      };
    }
    return toFormErrorState(error);
  }

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  redirect(`/orders/${id}`);
}

export async function cancelOrderAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("orders.cancel");
    await cancelOrder(id, { reason: field(formData, "reason") }, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { status: "success", message: "Pesanan berhasil dibatalkan." };
}

export async function recalculateOrderAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("orders.recalculate");
    const result = await recalculateOrder(
      id,
      { reason: field(formData, "reason") },
      context,
    );
    revalidatePath("/orders");
    revalidatePath(`/orders/${id}`);
    return {
      status: "success",
      message: `Total pesanan dihitung ulang menjadi ${formatCurrency(result.total_amount)}.`,
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}
