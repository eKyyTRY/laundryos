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
import {
  customerInputSchema,
  customerListQuerySchema,
  customerStatusSchema,
  type CustomerInput,
} from "@/lib/validations/customer";
import { idParamSchema } from "@/lib/validations/common";
import { phoneSearchCandidates } from "@/lib/utils/phone";
import type { Database, Json } from "@/types/database.types";

export type CustomerDTO = {
  id: string;
  name: string;
  phone: string | null;
  phone_normalized: string;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CustomerStatsDTO = {
  total_orders: number;
  total_spending: number | null;
  total_paid: number | null;
  last_order_at: string | null;
};

type CustomerRow = Database["public"]["Tables"]["customers"]["Row"];

function canSeeCustomerDetails(context: AuthContext): boolean {
  return (
    context.permissions.has("customers.manage") ||
    context.permissions.has("orders.create")
  );
}

function toCustomerDTO(
  row: CustomerRow,
  context: AuthContext,
): CustomerDTO {
  const detailed = canSeeCustomerDetails(context);
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    phone_normalized: row.phone_normalized,
    address: detailed ? row.address : null,
    notes: detailed ? row.notes : null,
    is_active: row.is_active,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function jsonRecord(value: Json): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

function rpcCustomerToDTO(
  value: Json,
  context: AuthContext,
): CustomerDTO {
  const record = jsonRecord(value);
  const detailed = canSeeCustomerDetails(context);
  return {
    id: String(record.id),
    name: String(record.name),
    phone: record.phone ? String(record.phone) : null,
    phone_normalized: String(record.phone_normalized ?? ""),
    address: detailed && record.address ? String(record.address) : null,
    notes: detailed && record.notes ? String(record.notes) : null,
    is_active: Boolean(record.is_active),
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
  };
}

export async function listCustomers(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<CustomerDTO>> {
  requirePermission(context, "customers.view");
  const query = parseInput(customerListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase
    .from("customers")
    .select("*", { count: "exact" });

  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    const filters = [`name.ilike."%${term}%"`];
    for (const candidate of phoneSearchCandidates(query.search ?? "")) {
      filters.push(`phone_normalized.ilike."%${candidate}%"`);
    }
    builder = builder.or(filters.join(","));
  }

  if (query.is_active) {
    builder = builder.eq("is_active", query.is_active === "true");
  }

  const [sortField, sortDirection] = query.sort.split(":") as [
    "name" | "created_at",
    "asc" | "desc",
  ];
  builder = builder.order(sortField, {
    ascending: sortDirection === "asc",
  });

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder.range(from, to);

  if (error) {
    throw mapSupabaseError(error);
  }

  return {
    items: (data ?? []).map((row) => toCustomerDTO(row, context)),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function listActiveCustomers(
  context: AuthContext,
): Promise<CustomerDTO[]> {
  requirePermission(context, "customers.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(500);

  if (error) {
    throw mapSupabaseError(error);
  }

  return (data ?? []).map((row) => toCustomerDTO(row, context));
}

export async function getCustomer(
  id: string,
  context: AuthContext,
): Promise<CustomerDTO> {
  requirePermission(context, "customers.view");
  const { id: customerId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", customerId)
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Pelanggan tidak ditemukan.");
  }

  return toCustomerDTO(data, context);
}

export async function getCustomerStats(
  customerId: string,
  context: AuthContext,
): Promise<CustomerStatsDTO> {
  requirePermission(context, "customers.view");
  const { id } = parseInput(idParamSchema, { id: customerId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_customer_stats", {
    p_customer_id: id,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  const record = jsonRecord(data);
  const canSeeFinancials = context.permissions.has("payments.view");

  return {
    total_orders: Number(record.total_orders ?? 0),
    total_spending: canSeeFinancials ? Number(record.total_spending ?? 0) : null,
    total_paid: canSeeFinancials ? Number(record.total_paid ?? 0) : null,
    last_order_at: record.last_order_at ? String(record.last_order_at) : null,
  };
}

export async function createCustomer(
  rawInput: unknown,
  context: AuthContext,
): Promise<CustomerDTO> {
  requirePermission(context, "customers.manage");
  const input = parseInput(customerInputSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_customer", {
    p_customer_id: null,
    p_name: input.name,
    p_phone: input.phone ?? null,
    p_address: input.address ?? null,
    p_notes: input.notes ?? null,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return rpcCustomerToDTO(data, context);
}

export async function updateCustomer(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<CustomerDTO> {
  requirePermission(context, "customers.manage");
  const { id: customerId } = parseInput(idParamSchema, { id });
  const input: CustomerInput = parseInput(customerInputSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("save_customer", {
    p_customer_id: customerId,
    p_name: input.name,
    p_phone: input.phone ?? null,
    p_address: input.address ?? null,
    p_notes: input.notes ?? null,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return rpcCustomerToDTO(data, context);
}

export async function setCustomerStatus(
  id: string,
  isActive: boolean,
  context: AuthContext,
): Promise<{ id: string; is_active: boolean; updated_at: string }> {
  requirePermission(context, "customers.manage");
  const { id: customerId } = parseInput(idParamSchema, { id });
  const input = parseInput(customerStatusSchema, { is_active: isActive });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("set_customer_status", {
    p_customer_id: customerId,
    p_is_active: input.is_active,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  const record = jsonRecord(data);
  return {
    id: String(record.id),
    is_active: Boolean(record.is_active),
    updated_at: String(record.updated_at),
  };
}
