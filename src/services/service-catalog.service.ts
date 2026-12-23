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
  serviceInputSchema,
  serviceListQuerySchema,
  serviceStatusSchema,
  type ServiceInput,
} from "@/lib/validations/service";
import type { Database, Json, PricingType } from "@/types/database.types";

export type ServiceDTO = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  pricing_type: PricingType;
  current_price: number;
  minimum_quantity: number;
  estimated_duration_hours: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ServicePriceHistoryDTO = {
  id: string;
  service_id: string;
  old_price: number;
  new_price: number;
  changed_by: string;
  changed_by_name: string | null;
  changed_at: string;
  reason: string | null;
};

type ServiceRow = Database["public"]["Tables"]["services"]["Row"];

function toServiceDTO(row: ServiceRow): ServiceDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    pricing_type: row.pricing_type,
    current_price: Number(row.current_price),
    minimum_quantity: Number(row.minimum_quantity),
    estimated_duration_hours: Number(row.estimated_duration_hours),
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

function rpcServiceToDTO(value: Json): ServiceDTO {
  const record = jsonRecord(value);
  return {
    id: String(record.id),
    name: String(record.name),
    description: record.description ? String(record.description) : null,
    category: record.category ? String(record.category) : null,
    pricing_type: String(record.pricing_type) as PricingType,
    current_price: Number(record.current_price ?? 0),
    minimum_quantity: Number(record.minimum_quantity ?? 0),
    estimated_duration_hours: Number(record.estimated_duration_hours ?? 0),
    is_active: Boolean(record.is_active),
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
  };
}

export async function listServices(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<ServiceDTO>> {
  requirePermission(context, "services.view");
  const query = parseInput(serviceListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase
    .from("services")
    .select("*", { count: "exact" });

  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    builder = builder.or(
      `name.ilike."%${term}%",category.ilike."%${term}%",description.ilike."%${term}%"`,
    );
  }

  if (query.is_active) {
    builder = builder.eq("is_active", query.is_active === "true");
  }
  if (query.category) {
    builder = builder.eq("category", query.category);
  }
  if (query.pricing_type) {
    builder = builder.eq("pricing_type", query.pricing_type);
  }

  const [sortField, sortDirection] = query.sort.split(":") as [
    "name" | "current_price" | "created_at",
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
    items: (data ?? []).map(toServiceDTO),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function listActiveServices(
  context: AuthContext,
): Promise<ServiceDTO[]> {
  requirePermission(context, "services.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(500);

  if (error) {
    throw mapSupabaseError(error);
  }

  return (data ?? []).map(toServiceDTO);
}

export async function getService(
  id: string,
  context: AuthContext,
): Promise<ServiceDTO> {
  requirePermission(context, "services.view");
  const { id: serviceId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("id", serviceId)
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Layanan tidak ditemukan.");
  }

  return toServiceDTO(data);
}

export async function getServicePriceHistory(
  serviceId: string,
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<ServicePriceHistoryDTO>> {
  requirePermission(context, "services.view");
  const { id } = parseInput(idParamSchema, { id: serviceId });
  const query = parseInput(paginationQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await supabase
    .from("service_price_histories")
    .select("*", { count: "exact" })
    .eq("service_id", id)
    .order("changed_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw mapSupabaseError(error);
  }

  const rows = data ?? [];
  const userIds = [...new Set(rows.map((row) => row.changed_by))];
  const nameById = new Map<string, string>();

  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds);

    for (const profile of profiles ?? []) {
      nameById.set(profile.id, profile.full_name);
    }
  }

  return {
    items: rows.map((row) => ({
      id: row.id,
      service_id: row.service_id,
      old_price: Number(row.old_price),
      new_price: Number(row.new_price),
      changed_by: row.changed_by,
      changed_by_name: nameById.get(row.changed_by) ?? null,
      changed_at: row.changed_at,
      reason: row.reason,
    })),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function createService(
  rawInput: unknown,
  context: AuthContext,
): Promise<ServiceDTO> {
  requirePermission(context, "services.manage");
  const input: ServiceInput = parseInput(serviceInputSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("create_service", {
    p_name: input.name,
    p_description: input.description ?? null,
    p_category: input.category ?? null,
    p_pricing_type: input.pricing_type,
    p_current_price: input.current_price,
    p_minimum_quantity: input.minimum_quantity,
    p_estimated_duration_hours: input.estimated_duration_hours,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return rpcServiceToDTO(data);
}

export async function updateService(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<ServiceDTO> {
  requirePermission(context, "services.manage");
  const { id: serviceId } = parseInput(idParamSchema, { id });
  const input: ServiceInput = parseInput(serviceInputSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("update_service", {
    p_service_id: serviceId,
    p_name: input.name,
    p_description: input.description ?? null,
    p_category: input.category ?? null,
    p_pricing_type: input.pricing_type,
    p_current_price: input.current_price,
    p_minimum_quantity: input.minimum_quantity,
    p_estimated_duration_hours: input.estimated_duration_hours,
    p_reason: input.reason ?? null,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return rpcServiceToDTO(data);
}

export async function setServiceStatus(
  id: string,
  isActive: boolean,
  context: AuthContext,
): Promise<ServiceDTO> {
  requirePermission(context, "services.manage");
  const { id: serviceId } = parseInput(idParamSchema, { id });
  const input = parseInput(serviceStatusSchema, { is_active: isActive });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("set_service_status", {
    p_service_id: serviceId,
    p_is_active: input.is_active,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return rpcServiceToDTO(data);
}
