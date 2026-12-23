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
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapSupabaseError } from "@/lib/rpc";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { jakartaDayRangeToUtc } from "@/lib/utils/date";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  employeeActivityQuerySchema,
  employeeCreateSchema,
  employeeListQuerySchema,
  employeeStatusSchema,
  employeeUpdateSchema,
  type EmployeeActivityQuery,
  type EmployeeListQuery,
} from "@/lib/validations/employee";
import type {
  Database,
  EmploymentStatus,
  Json,
} from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AuditLogRow = Database["public"]["Tables"]["audit_logs"]["Row"];

export type EmployeeDTO = {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: string;
  role_name: string | null;
  is_active: boolean;
  employment_status: EmploymentStatus;
  created_at: string;
  updated_at: string;
};

export type RoleDTO = {
  id: string;
  name: string;
  description: string | null;
};

export type EmployeeActivityDTO = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: Json | null;
  new_values: Json | null;
  created_at: string;
};

export type EmployeeActivityResult = {
  items: EmployeeActivityDTO[];
  meta: ReturnType<typeof buildPaginationMeta>;
  summary: {
    orders_received: number;
    status_changes: number;
    completed_orders: number;
    qc_submissions: number;
    payments_verified: number;
  };
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

function mapEmployee(
  row: Pick<
    ProfileRow,
    | "id"
    | "email"
    | "full_name"
    | "phone"
    | "role_id"
    | "is_active"
    | "employment_status"
    | "created_at"
    | "updated_at"
  >,
  roleName: string | null,
): EmployeeDTO {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role_id: row.role_id,
    role_name: roleName,
    is_active: row.is_active,
    employment_status: row.employment_status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapEmployeeJson(
  record: Record<string, Json | undefined>,
  roleName: string | null,
): EmployeeDTO {
  return {
    id: String(record.id),
    email: String(record.email),
    full_name: String(record.full_name),
    phone: record.phone ? String(record.phone) : null,
    role_id: String(record.role_id),
    role_name: roleName,
    is_active: Boolean(record.is_active),
    employment_status: String(
      record.employment_status,
    ) as EmploymentStatus,
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
  };
}

async function roleNameMap(): Promise<Map<string, string>> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.from("roles").select("id, name");
  if (error) throw mapSupabaseError(error);
  return new Map((data ?? []).map((row) => [row.id, row.name]));
}

export async function listRoles(context: AuthContext): Promise<RoleDTO[]> {
  requirePermission(context, "employees.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("roles")
    .select("id, name, description")
    .order("name", { ascending: true });
  if (error) throw mapSupabaseError(error);
  const order = ["OWNER", "ADMIN", "OPERATOR"];
  return (data ?? []).sort(
    (a, b) => order.indexOf(a.name) - order.indexOf(b.name),
  );
}

export async function listEmployees(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<EmployeeDTO>> {
  requirePermission(context, "employees.view");
  const query: EmployeeListQuery = parseInput(
    employeeListQuerySchema,
    rawQuery,
  );
  const supabase = await createServerSupabaseClient();

  let builder = supabase.from("profiles").select("*", { count: "exact" });
  if (query.role_id) builder = builder.eq("role_id", query.role_id);
  if (query.is_active) builder = builder.eq("is_active", query.is_active === "true");
  if (query.employment_status) {
    builder = builder.eq("employment_status", query.employment_status);
  }
  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    builder = builder.or(
      `full_name.ilike."%${term}%",email.ilike."%${term}%",phone.ilike."%${term}%"`,
    );
  }

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder
    .order("full_name", { ascending: true })
    .range(from, to);
  if (error) throw mapSupabaseError(error);

  const roles = await roleNameMap();
  return {
    items: (data ?? []).map((row) => mapEmployee(row, roles.get(row.role_id) ?? null)),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function getEmployee(
  id: string,
  context: AuthContext,
): Promise<EmployeeDTO> {
  requirePermission(context, "employees.view");
  const { id: profileId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", profileId)
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Karyawan tidak ditemukan.");
  }
  const roles = await roleNameMap();
  return mapEmployee(data, roles.get(data.role_id) ?? null);
}

export async function createEmployee(
  rawInput: unknown,
  context: AuthContext,
): Promise<EmployeeDTO> {
  requirePermission(context, "employees.manage");
  enforceRateLimit(`employee-create:${context.userId}`, {
    limit: 10,
    windowMs: 60_000,
  });
  const input = parseInput(employeeCreateSchema, rawInput);

  const roles = await roleNameMap();
  if (!roles.has(input.role_id)) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Role tidak ditemukan.",
      { role_id: ["Role tidak ditemukan."] },
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: createdUser, error: createError } =
    await admin.auth.admin.createUser({
      email: input.email,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });

  if (createError || !createdUser.user) {
    const message = (createError?.message ?? "").toLowerCase();
    if (
      message.includes("already") ||
      message.includes("registered") ||
      message.includes("exists")
    ) {
      throw new AppError("CONFLICT", 409, "Email sudah digunakan.");
    }
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Akun login karyawan gagal dibuat. Coba lagi beberapa saat lagi.",
    );
  }

  const userId = createdUser.user.id;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("create_employee_profile", {
    p_user_id: userId,
    p_email: input.email,
    p_full_name: input.full_name,
    p_phone: input.phone ?? null,
    p_role_id: input.role_id,
  });

  if (error) {
    // Kompensasi: hapus akun auth yang baru dibuat agar tidak menggantung.
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // Abaikan kegagalan kompensasi; error utama tetap dilaporkan.
    }
    throw mapSupabaseError(error);
  }

  return mapEmployeeJson(jsonRecord(data), roles.get(input.role_id) ?? null);
}

export async function updateEmployee(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<EmployeeDTO> {
  requirePermission(context, "employees.manage");
  const { id: profileId } = parseInput(idParamSchema, { id });
  const input = parseInput(employeeUpdateSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("update_employee", {
    p_profile_id: profileId,
    p_full_name: input.full_name,
    p_phone: input.phone ?? null,
    p_role_id: input.role_id,
    p_employment_status: input.employment_status,
    p_reason: input.reason ?? null,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  const roles = await roleNameMap();
  return mapEmployeeJson(record, roles.get(String(record.role_id)) ?? null);
}

async function syncAuthBan(userId: string, isActive: boolean): Promise<void> {
  try {
    const admin = createAdminSupabaseClient();
    await admin.auth.admin.updateUserById(userId, {
      ban_duration: isActive ? "none" : "876000h",
    });
  } catch {
    // Profil nonaktif tetap menolak akses di server; sinkronisasi ban best-effort.
  }
}

export async function setEmployeeStatus(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<EmployeeDTO> {
  requirePermission(context, "employees.manage");
  const { id: profileId } = parseInput(idParamSchema, { id });
  const input = parseInput(employeeStatusSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("set_employee_status", {
    p_profile_id: profileId,
    p_is_active: input.is_active,
    p_reason: input.reason ?? null,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  await syncAuthBan(profileId, input.is_active);
  const roles = await roleNameMap();
  return mapEmployeeJson(record, roles.get(String(record.role_id)) ?? null);
}

export async function resetEmployeePassword(
  id: string,
  context: AuthContext,
  origin?: string | null,
): Promise<{ sent: true }> {
  requirePermission(context, "employees.manage");
  enforceRateLimit(`employee-reset:${context.userId}`, {
    limit: 10,
    windowMs: 60_000,
  });
  const employee = await getEmployee(id, context);
  const baseUrl = (
    origin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    ""
  ).replace(/\/+$/, "");
  if (!baseUrl) {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "URL aplikasi belum dikonfigurasi untuk tautan reset password.",
    );
  }
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(employee.email, {
    redirectTo: `${baseUrl}/auth/callback?next=/reset-password`,
  });
  if (error) {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Email reset password gagal dikirim. Coba lagi beberapa saat lagi.",
    );
  }
  return { sent: true };
}

export async function getEmployeeActivity(
  id: string,
  rawQuery: unknown,
  context: AuthContext,
): Promise<EmployeeActivityResult> {
  requirePermission(context, "employees.view");
  const employee = await getEmployee(id, context);
  const query: EmployeeActivityQuery = parseInput(
    employeeActivityQuerySchema,
    rawQuery,
  );
  const { startIso, endIso } = jakartaDayRangeToUtc(
    query.start_date,
    query.end_date,
  );
  const supabase = await createServerSupabaseClient();

  let auditBuilder = supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .eq("user_id", employee.id);
  if (startIso) auditBuilder = auditBuilder.gte("created_at", startIso);
  if (endIso) auditBuilder = auditBuilder.lt("created_at", endIso);
  const { from, to } = paginationRange(query.page, query.limit);
  const { data: logs, error: logsError, count } = await auditBuilder
    .order("created_at", { ascending: false })
    .range(from, to);
  if (logsError) throw mapSupabaseError(logsError);

  const ordersQuery = supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("received_by", employee.id);
  const statusQuery = supabase
    .from("order_status_histories")
    .select("id", { count: "exact", head: true })
    .eq("changed_by", employee.id);
  const completedQuery = supabase
    .from("order_status_histories")
    .select("id", { count: "exact", head: true })
    .eq("changed_by", employee.id)
    .eq("new_status", "COMPLETED");
  const qcQuery = supabase
    .from("quality_checks")
    .select("id", { count: "exact", head: true })
    .eq("inspector_id", employee.id);
  const paymentsQuery = supabase
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("verified_by", employee.id);

  const scoped = [
    startIso
      ? ordersQuery.gte("created_at", startIso)
      : ordersQuery,
    startIso
      ? statusQuery.gte("changed_at", startIso)
      : statusQuery,
    startIso
      ? completedQuery.gte("changed_at", startIso)
      : completedQuery,
    startIso ? qcQuery.gte("inspected_at", startIso) : qcQuery,
    startIso ? paymentsQuery.gte("received_at", startIso) : paymentsQuery,
  ];
  const endScoped = [
    endIso ? scoped[0].lt("created_at", endIso) : scoped[0],
    endIso ? scoped[1].lt("changed_at", endIso) : scoped[1],
    endIso ? scoped[2].lt("changed_at", endIso) : scoped[2],
    endIso ? scoped[3].lt("inspected_at", endIso) : scoped[3],
    endIso ? scoped[4].lt("received_at", endIso) : scoped[4],
  ];

  const [ordersRes, statusRes, completedRes, qcRes, paymentsRes] =
    await Promise.all(endScoped);
  const results = [ordersRes, statusRes, completedRes, qcRes, paymentsRes];
  for (const result of results) {
    if (result.error) throw mapSupabaseError(result.error);
  }

  const rows = (logs ?? []) as AuditLogRow[];
  return {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      old_values: row.old_values,
      new_values: row.new_values,
      created_at: row.created_at,
    })),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
    summary: {
      orders_received: ordersRes.count ?? 0,
      status_changes: statusRes.count ?? 0,
      completed_orders: completedRes.count ?? 0,
      qc_submissions: qcRes.count ?? 0,
      payments_verified: paymentsRes.count ?? 0,
    },
  };
}
