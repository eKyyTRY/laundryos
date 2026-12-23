import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import {
  buildPaginationMeta,
  paginationRange,
  sanitizeSearchTerm,
  type Paginated,
} from "@/lib/pagination";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";
import { idParamSchema, paginationQuerySchema } from "@/lib/validations/common";
import {
  inventoryCategorySchema,
  inventoryItemSaveSchema,
  inventoryListQuerySchema,
  inventoryTransactionSchema,
  supplierSchema,
  type InventoryListQuery,
} from "@/lib/validations/inventory";
import type {
  Database,
  InventoryTransactionType,
  Json,
} from "@/types/database.types";

type ItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type TransactionRow =
  Database["public"]["Tables"]["inventory_transactions"]["Row"];
type CategoryRow = Database["public"]["Tables"]["inventory_categories"]["Row"];
type SupplierRow = Database["public"]["Tables"]["suppliers"]["Row"];

export type InventoryCategoryDTO = {
  id: string;
  name: string;
  description: string | null;
};

export type SupplierDTO = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
};

export type InventoryItemDTO = {
  id: string;
  category_id: string | null;
  category_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  name: string;
  sku: string | null;
  unit: string;
  current_stock: number;
  minimum_stock: number;
  average_purchase_price: number;
  is_active: boolean;
  is_low_stock: boolean;
  created_at: string;
  updated_at: string;
};

export type InventoryTransactionDTO = {
  id: string;
  inventory_item_id: string;
  transaction_type: InventoryTransactionType;
  quantity: number;
  unit_cost: number | null;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
};

export type InventoryTransactionResult = {
  transaction_id: string;
  inventory_item_id: string;
  transaction_type: InventoryTransactionType;
  quantity: number;
  unit_cost: number | null;
  current_stock: number;
  average_purchase_price: number;
  is_low_stock: boolean;
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

async function mapItems(rows: ItemRow[]): Promise<InventoryItemDTO[]> {
  if (rows.length === 0) return [];
  const supabase = await createServerSupabaseClient();
  const categoryIds = [
    ...new Set(
      rows
        .map((row) => row.category_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const supplierIds = [
    ...new Set(
      rows
        .map((row) => row.supplier_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [categoriesResult, suppliersResult] = await Promise.all([
    categoryIds.length > 0
      ? supabase
          .from("inventory_categories")
          .select("id, name")
          .in("id", categoryIds)
      : Promise.resolve({ data: [], error: null }),
    supplierIds.length > 0
      ? supabase.from("suppliers").select("id, name").in("id", supplierIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (categoriesResult.error) throw mapSupabaseError(categoriesResult.error);
  if (suppliersResult.error) throw mapSupabaseError(suppliersResult.error);
  const categoryMap = new Map(
    (categoriesResult.data ?? []).map((row) => [row.id, row.name]),
  );
  const supplierMap = new Map(
    (suppliersResult.data ?? []).map((row) => [row.id, row.name]),
  );

  return rows.map((row) => {
    const currentStock = Number(row.current_stock);
    const minimumStock = Number(row.minimum_stock);
    return {
      id: row.id,
      category_id: row.category_id,
      category_name: row.category_id
        ? (categoryMap.get(row.category_id) ?? null)
        : null,
      supplier_id: row.supplier_id,
      supplier_name: row.supplier_id
        ? (supplierMap.get(row.supplier_id) ?? null)
        : null,
      name: row.name,
      sku: row.sku,
      unit: row.unit,
      current_stock: currentStock,
      minimum_stock: minimumStock,
      average_purchase_price: Number(row.average_purchase_price),
      is_active: row.is_active,
      is_low_stock: row.is_active && currentStock <= minimumStock,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

export async function listInventoryCategories(
  context: AuthContext,
): Promise<InventoryCategoryDTO[]> {
  requirePermission(context, "inventory.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("inventory_categories")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw mapSupabaseError(error);
  return ((data ?? []) as CategoryRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
  }));
}

export async function listSuppliers(
  context: AuthContext,
): Promise<SupplierDTO[]> {
  requirePermission(context, "inventory.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw mapSupabaseError(error);
  return ((data ?? []) as SupplierRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
  }));
}

export async function listInventoryItems(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<InventoryItemDTO>> {
  requirePermission(context, "inventory.view");
  const query: InventoryListQuery = parseInput(
    inventoryListQuerySchema,
    rawQuery,
  );
  const supabase = await createServerSupabaseClient();
  let builder = supabase
    .from("inventory_items")
    .select("*", { count: "exact" });

  if (query.category_id) {
    builder = builder.eq("category_id", query.category_id);
  }
  if (query.is_active) {
    builder = builder.eq("is_active", query.is_active === "true");
  }
  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    builder = builder.or(
      `name.ilike."%${term}%",sku.ilike."%${term}%"`,
    );
  }

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder
    .order("name", { ascending: true })
    .range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = (data ?? []) as ItemRow[];
  return {
    items: await mapItems(rows),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function getInventoryItem(
  id: string,
  context: AuthContext,
): Promise<InventoryItemDTO> {
  requirePermission(context, "inventory.view");
  const { id: itemId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("id", itemId)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Item inventaris tidak ditemukan.");
  }
  const [dto] = await mapItems([data as ItemRow]);
  return dto;
}

export async function listLowStockItems(
  context: AuthContext,
): Promise<InventoryItemDTO[]> {
  requirePermission(context, "inventory.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(200);
  if (error) throw mapSupabaseError(error);
  const items = await mapItems((data ?? []) as ItemRow[]);
  return items.filter((item) => item.is_low_stock);
}

export async function listInventoryHistory(
  itemId: string,
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<InventoryTransactionDTO>> {
  requirePermission(context, "inventory.view");
  const { id } = parseInput(idParamSchema, { id: itemId });
  const query = parseInput(paginationQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await supabase
    .from("inventory_transactions")
    .select("*", { count: "exact" })
    .eq("inventory_item_id", id)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = (data ?? []) as TransactionRow[];
  const creatorIds = [...new Set(rows.map((row) => row.created_by))];
  const { data: profiles, error: profileError } =
    creatorIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", creatorIds)
      : { data: [], error: null };
  if (profileError) throw mapSupabaseError(profileError);
  const profileMap = new Map(
    (profiles ?? []).map((row) => [row.id, row.full_name]),
  );

  return {
    items: rows.map((row) => ({
      id: row.id,
      inventory_item_id: row.inventory_item_id,
      transaction_type: row.transaction_type as InventoryTransactionType,
      quantity: Number(row.quantity),
      unit_cost: row.unit_cost === null ? null : Number(row.unit_cost),
      reference_type: row.reference_type,
      reference_id: row.reference_id,
      notes: row.notes,
      created_by: row.created_by,
      created_by_name: profileMap.get(row.created_by) ?? null,
      created_at: row.created_at,
    })),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function getNegativeStockPolicy(
  context: AuthContext,
): Promise<boolean> {
  requirePermission(context, "inventory.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("business_settings")
    .select("setting_value")
    .eq("setting_key", "inventory.allow_negative_stock")
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  const value = data?.setting_value;
  return value === true || value === "true";
}

export async function saveInventoryCategory(
  categoryId: string | null,
  rawInput: unknown,
  context: AuthContext,
): Promise<InventoryCategoryDTO> {
  requirePermission(context, "inventory.manage");
  const input = parseInput(inventoryCategorySchema, rawInput);
  const id = categoryId
    ? parseInput(idParamSchema, { id: categoryId }).id
    : null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_inventory_category", {
    p_category_id: id,
    p_name: input.name,
    p_description: input.description ?? null,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    id: String(record.id),
    name: String(record.name),
    description: record.description ? String(record.description) : null,
  };
}

export async function saveSupplier(
  supplierId: string | null,
  rawInput: unknown,
  context: AuthContext,
): Promise<SupplierDTO> {
  requirePermission(context, "inventory.manage");
  const input = parseInput(supplierSchema, rawInput);
  const id = supplierId
    ? parseInput(idParamSchema, { id: supplierId }).id
    : null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_supplier", {
    p_supplier_id: id,
    p_name: input.name,
    p_phone: input.phone ?? null,
    p_address: input.address ?? null,
    p_notes: input.notes ?? null,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    id: String(record.id),
    name: String(record.name),
    phone: record.phone ? String(record.phone) : null,
    address: record.address ? String(record.address) : null,
    notes: record.notes ? String(record.notes) : null,
  };
}

export async function saveInventoryItem(
  itemId: string | null,
  rawInput: unknown,
  context: AuthContext,
): Promise<InventoryItemDTO> {
  requirePermission(context, "inventory.manage");
  const input = parseInput(inventoryItemSaveSchema, rawInput);
  const id = itemId ? parseInput(idParamSchema, { id: itemId }).id : null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_inventory_item", {
    p_item_id: id,
    p_category_id: input.category_id ?? null,
    p_supplier_id: input.supplier_id ?? null,
    p_name: input.name,
    p_sku: input.sku ?? null,
    p_unit: input.unit,
    p_minimum_stock: input.minimum_stock,
    p_is_active: input.is_active,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return getInventoryItem(String(record.id), context);
}

export async function recordInventoryTransaction(
  itemId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<InventoryTransactionResult> {
  requirePermission(context, "inventory.manage");
  const { id } = parseInput(idParamSchema, { id: itemId });
  const input = parseInput(inventoryTransactionSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc(
    "record_inventory_transaction",
    {
      p_item_id: id,
      p_transaction_type: input.transaction_type,
      p_quantity: input.quantity,
      p_unit_cost: input.unit_cost ?? null,
      p_reference_type: input.reference_type ?? null,
      p_reference_id: input.reference_id ?? null,
      p_notes: input.notes ?? null,
    },
  );
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    transaction_id: String(record.transaction_id),
    inventory_item_id: String(record.inventory_item_id),
    transaction_type: String(
      record.transaction_type,
    ) as InventoryTransactionType,
    quantity: Number(record.quantity),
    unit_cost: record.unit_cost === null ? null : Number(record.unit_cost),
    current_stock: Number(record.current_stock),
    average_purchase_price: Number(record.average_purchase_price),
    is_low_stock: Boolean(record.is_low_stock),
  };
}

export async function setNegativeStockPolicy(
  allow: boolean,
  context: AuthContext,
): Promise<{ allow: boolean }> {
  requirePermission(context, "settings.manage");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc(
    "set_inventory_negative_policy",
    { p_allow: allow },
  );
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return { allow: record.setting_value === true || record.setting_value === "true" };
}
