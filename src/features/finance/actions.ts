"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import {
  PAYMENT_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
  type PaymentStatus,
  type VerificationStatus,
} from "@/lib/domain/constants";
import { formatCurrency } from "@/lib/utils/format";
import {
  cancelExpense,
  saveExpense,
} from "@/services/expense.service";
import {
  createPayment,
  rejectPayment,
  reversePayment,
  verifyPayment,
} from "@/services/payment.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateFinance(orderId?: string) {
  revalidatePath("/finance");
  revalidatePath("/finance/expenses");
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
  if (orderId) {
    revalidatePath(`/orders/${orderId}`);
    revalidatePath("/orders");
  }
}

export async function createPaymentAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const orderId = field(formData, "order_id");

  try {
    const context = await getApiAuth("payments.manage");
    const result = await createPayment(
      orderId,
      {
        payment_method: field(formData, "payment_method"),
        amount: field(formData, "amount"),
        reference_number: field(formData, "reference_number"),
        notes: field(formData, "notes"),
      },
      field(formData, "idempotency_key"),
      context,
    );
    revalidateFinance(orderId);
    return {
      status: "success",
      message: `Pembayaran ${result.payment_number} tercatat (${VERIFICATION_STATUS_LABELS[result.verification_status as VerificationStatus] ?? result.verification_status}). Status bayar: ${PAYMENT_STATUS_LABELS[result.payment_status as PaymentStatus] ?? result.payment_status}.`,
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function verifyPaymentAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const orderId = field(formData, "order_id");

  try {
    const context = await getApiAuth("payments.verify");
    const result = await verifyPayment(field(formData, "id"), context);
    revalidateFinance(orderId);
    return {
      status: "success",
      message: `Pembayaran ${result.payment_number} terverifikasi. Status bayar: ${PAYMENT_STATUS_LABELS[result.payment_status as PaymentStatus] ?? result.payment_status}.`,
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function rejectPaymentAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const orderId = field(formData, "order_id");

  try {
    const context = await getApiAuth("payments.verify");
    await rejectPayment(
      field(formData, "id"),
      { reason: field(formData, "reason") },
      context,
    );
    revalidateFinance(orderId);
    return { status: "success", message: "Pembayaran ditolak." };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function reversePaymentAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const orderId = field(formData, "order_id");

  try {
    const context = await getApiAuth("payments.reverse");
    const result = await reversePayment(
      field(formData, "id"),
      {
        amount: field(formData, "amount"),
        reason: field(formData, "reason"),
      },
      field(formData, "idempotency_key"),
      context,
    );
    revalidateFinance(orderId);
    return {
      status: "success",
      message: `Reversal ${formatCurrency(result.amount)} tercatat. Status bayar: ${PAYMENT_STATUS_LABELS[result.payment_status as PaymentStatus] ?? result.payment_status}.`,
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function saveExpenseAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  let expenseId: string;

  try {
    const context = await getApiAuth(
      id ? "expenses.manage" : "expenses.create",
    );
    const expense = await saveExpense(
      id || null,
      {
        category_id: field(formData, "category_id"),
        amount: field(formData, "amount"),
        description: field(formData, "description"),
        expense_date: field(formData, "expense_date"),
        payment_method: field(formData, "payment_method"),
      },
      context,
      field(formData, "idempotency_key") || null,
    );
    expenseId = expense.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateFinance();
  redirect(`/finance/expenses/${expenseId}`);
}

export async function cancelExpenseAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");

  try {
    const context = await getApiAuth("expenses.manage");
    await cancelExpense(id, { reason: field(formData, "reason") }, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateFinance();
  revalidatePath(`/finance/expenses/${id}`);
  return { status: "success", message: "Pengeluaran dibatalkan." };
}
