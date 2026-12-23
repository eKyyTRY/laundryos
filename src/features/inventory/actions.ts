"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFormErrorState } from "@/features/shared/action-utils";
import type { FormActionState } from "@/features/shared/form-state";
import { getApiAuth } from "@/lib/api/handler";
import { formatQuantity } from "@/lib/utils/format";
import {
  recordInventoryTransaction,
  saveInventoryCategory,
  saveInventoryItem,
  saveSupplier,
  setNegativeStockPolicy,
} from "@/services/inventory.service";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateInventory(itemId?: string) {
  revalidatePath("/inventory");
  revalidatePath("/inventory/alerts");
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
  if (itemId) revalidatePath(`/inventory/${itemId}`);
}

export async function saveInventoryItemAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const id = field(formData, "id");
  let itemId: string;

  try {
    const context = await getApiAuth("inventory.manage");
    const item = await saveInventoryItem(
      id || null,
      {
        category_id: field(formData, "category_id"),
        supplier_id: field(formData, "supplier_id"),
        name: field(formData, "name"),
        sku: field(formData, "sku"),
        unit: field(formData, "unit"),
        minimum_stock: field(formData, "minimum_stock"),
        is_active: field(formData, "is_active") !== "false",
      },
      context,
    );
    itemId = item.id;
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidateInventory(itemId);
  redirect(`/inventory/${itemId}`);
}

export async function recordInventoryTransactionAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const itemId = field(formData, "item_id");

  try {
    const context = await getApiAuth("inventory.manage");
    const result = await recordInventoryTransaction(
      itemId,
      {
        transaction_type: field(formData, "transaction_type"),
        quantity: field(formData, "quantity"),
        unit_cost: field(formData, "unit_cost"),
        reference_type: field(formData, "reference_type"),
        reference_id: field(formData, "reference_id"),
        notes: field(formData, "notes"),
      },
      context,
    );
    revalidateInventory(itemId);
    return {
      status: "success",
      message: `Transaksi tercatat. Stok sekarang ${formatQuantity(result.current_stock)}.`,
    };
  } catch (error) {
    return toFormErrorState(error);
  }
}

export async function saveInventoryCategoryAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  try {
    const context = await getApiAuth("inventory.manage");
    await saveInventoryCategory(
      field(formData, "id") || null,
      {
        name: field(formData, "name"),
        description: field(formData, "description"),
      },
      context,
    );
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/inventory/categories");
  revalidatePath("/inventory");
  return { status: "success", message: "Kategori inventaris disimpan." };
}

export async function saveSupplierAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  try {
    const context = await getApiAuth("inventory.manage");
    await saveSupplier(
      field(formData, "id") || null,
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

  revalidatePath("/inventory/suppliers");
  revalidatePath("/inventory");
  return { status: "success", message: "Supplier disimpan." };
}

export async function setNegativePolicyAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const allow = field(formData, "allow") === "true";

  try {
    const context = await getApiAuth("settings.manage");
    await setNegativeStockPolicy(allow, context);
  } catch (error) {
    return toFormErrorState(error);
  }

  revalidatePath("/inventory/alerts");
  revalidatePath("/inventory");
  return {
    status: "success",
    message: allow
      ? "Stok negatif diizinkan sementara. Semua transaksi tetap tercatat."
      : "Stok negatif kembali ditolak.",
  };
}
