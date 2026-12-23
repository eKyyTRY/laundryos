import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import { hashRequestPayload } from "@/lib/idempotency";
import {
  buildPaginationMeta,
  paginationRange,
  sanitizeSearchTerm,
  type Paginated,
} from "@/lib/pagination";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  expenseCancelSchema,
  expenseListQuerySchema,
  expenseSaveSchema,
  type ExpenseListQuery,
} from "@/lib/validations/expense";
import type {
  Database,
  ExpenseStatus,
  Json,
  PaymentMethod,
} from "@/types/database.types";

type ExpenseRow = Database["public"]["Tables"]["expenses"]["Row"];
type CategoryRow = Database["public"]["Tables"]["expense_categories"]["Row"];

export type ExpenseCategoryDTO = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
};

export type ExpenseDTO = {
  id: string;
  category_id: string;
  category_name: string | null;
  amount: number;
  description: string;
  expense_date: string;
  payment_method: PaymentMethod | null;
  status: ExpenseStatus;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

async function mapExpenses(rows: ExpenseRow[]): Promise<ExpenseDTO[]> {
  if (rows.length === 0) return [];
  const supabase = await createServerSupabaseClient();
  const categoryIds = [...new Set(rows.map((row) => row.category_id))];
  const profileIds = [
    ...new Set(
      rows
        .map((row) => row.created_by)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [categoriesResult, profilesResult] = await Promise.all([
    supabase
      .from("expense_categories")
      .select("id, name")
      .in("id", categoryIds),
    profileIds.length > 0
      ? supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (categoriesResult.error) throw mapSupabaseError(categoriesResult.error);
  if (profilesResult.error) throw mapSupabaseError(profilesResult.error);
  const categoryMap = new Map(
    (categoriesResult.data ?? []).map((row) => [row.id, row.name]),
  );
  const profileMap = new Map(
    (profilesResult.data ?? []).map((row) => [row.id, row.full_name]),
  );

  return rows.map((row) => ({
    id: row.id,
    category_id: row.category_id,
    category_name: categoryMap.get(row.category_id) ?? null,
    amount: Number(row.amount),
    description: row.description,
    expense_date: row.expense_date,
    payment_method: row.payment_method as PaymentMethod | null,
    status: row.status as ExpenseStatus,
    created_by: row.created_by,
    created_by_name: profileMap.get(row.created_by) ?? null,
    created_at: row.created_at,
    cancelled_at: row.cancelled_at,
    cancelled_by: row.cancelled_by,
    cancellation_reason: row.cancellation_reason,
  }));
}

export async function listExpenseCategories(
  context: AuthContext,
): Promise<ExpenseCategoryDTO[]> {
  requirePermission(context, "expenses.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("expense_categories")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error) throw mapSupabaseError(error);
  return ((data ?? []) as CategoryRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    is_active: row.is_active,
  }));
}

export async function listExpenses(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<ExpenseDTO>> {
  requirePermission(context, "expenses.view");
  const query: ExpenseListQuery = parseInput(expenseListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase
    .from("expenses")
    .select("*", { count: "exact" });

  if (query.category_id) {
    builder = builder.eq("category_id", query.category_id);
  }
  if (query.status) builder = builder.eq("status", query.status);
  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) builder = builder.ilike("description", `%${term}%`);
  if (query.start_date) builder = builder.gte("expense_date", query.start_date);
  if (query.end_date) builder = builder.lte("expense_date", query.end_date);

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = (data ?? []) as ExpenseRow[];
  return {
    items: await mapExpenses(rows),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function getExpense(
  id: string,
  context: AuthContext,
): Promise<ExpenseDTO> {
  requirePermission(context, "expenses.view");
  const { id: expenseId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", expenseId)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Pengeluaran tidak ditemukan.");
  }
  const [dto] = await mapExpenses([data as ExpenseRow]);
  return dto;
}

export async function saveExpense(
  expenseId: string | null,
  rawInput: unknown,
  context: AuthContext,
  idempotencyKey?: string | null,
): Promise<ExpenseDTO> {
  requirePermission(
    context,
    expenseId === null ? "expenses.create" : "expenses.manage",
  );
  const input = parseInput(expenseSaveSchema, rawInput);
  const id = expenseId
    ? parseInput(idParamSchema, { id: expenseId }).id
    : null;
  const key = idempotencyKey?.trim() || null;
  const requestHash = key
    ? hashRequestPayload({ expense_id: id, ...input })
    : null;

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_expense", {
    p_expense_id: id,
    p_category_id: input.category_id,
    p_amount: input.amount,
    p_description: input.description,
    p_expense_date: input.expense_date,
    p_payment_method: input.payment_method ?? null,
    p_idempotency_key: key,
    p_request_hash: requestHash,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return getExpense(String(record.id), context);
}

export async function cancelExpense(
  expenseId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<{ id: string; status: string }> {
  requirePermission(context, "expenses.manage");
  const { id } = parseInput(idParamSchema, { id: expenseId });
  const input = parseInput(expenseCancelSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("cancel_expense", {
    p_expense_id: id,
    p_reason: input.reason,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return { id: String(record.id), status: String(record.status) };
}
