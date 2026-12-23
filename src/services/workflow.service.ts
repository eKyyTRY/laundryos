import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import {
  ORDER_STATUSES,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/domain/constants";
import {
  buildPaginationMeta,
  paginationRange,
  sanitizeSearchTerm,
  type Paginated,
} from "@/lib/pagination";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { phoneSearchCandidates } from "@/lib/utils/phone";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  correctOrderStatusSchema,
  operationsQueueQuerySchema,
  transitionOrderSchema,
} from "@/lib/validations/workflow";
import type { Database } from "@/types/database.types";

import { getOrder, type OrderDetailDTO } from "./order.service";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];

export type OperationsOverview = {
  counts: Record<OrderStatus, number>;
  active_total: number;
  overdue_total: number;
  due_soon_total: number;
};

export type QueueOrderDTO = {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  order_status: OrderStatus;
  payment_status: PaymentStatus | null;
  order_date: string;
  due_date: string | null;
  total_amount: number | null;
  is_overdue: boolean;
  is_due_soon: boolean;
};

const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

function emptyCounts(): Record<OrderStatus, number> {
  return Object.fromEntries(
    ORDER_STATUSES.map((status) => [status, 0]),
  ) as Record<OrderStatus, number>;
}

export async function getOperationsOverview(
  context: AuthContext,
): Promise<OperationsOverview> {
  requirePermission(context, "workflow.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("orders")
    .select("order_status, due_date")
    .not("order_status", "in", "(COMPLETED,CANCELLED)");

  if (error) throw mapSupabaseError(error);

  const counts = emptyCounts();
  const now = Date.now();
  let overdue = 0;
  let dueSoon = 0;
  let active = 0;

  for (const row of data ?? []) {
    const status = row.order_status as OrderStatus;
    counts[status] = (counts[status] ?? 0) + 1;
    active += 1;
    if (row.due_date) {
      const dueMs = new Date(row.due_date).getTime();
      if (dueMs < now) overdue += 1;
      else if (dueMs <= now + DUE_SOON_WINDOW_MS) dueSoon += 1;
    }
  }

  return {
    counts,
    active_total: active,
    overdue_total: overdue,
    due_soon_total: dueSoon,
  };
}

export async function listQueueOrders(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<QueueOrderDTO>> {
  requirePermission(context, "workflow.view");
  const query = parseInput(operationsQueueQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const soonIso = new Date(now.getTime() + DUE_SOON_WINDOW_MS).toISOString();

  let builder = supabase.from("orders").select("*", { count: "exact" });

  if (query.scope === "active") {
    builder = builder.not("order_status", "in", "(COMPLETED,CANCELLED)");
  } else if (query.scope === "overdue") {
    builder = builder
      .not("order_status", "in", "(COMPLETED,CANCELLED)")
      .lt("due_date", nowIso);
  } else if (query.scope === "due_soon") {
    builder = builder
      .not("order_status", "in", "(COMPLETED,CANCELLED)")
      .gte("due_date", nowIso)
      .lte("due_date", soonIso);
  }

  if (query.status) {
    builder = builder.eq("order_status", query.status);
  }

  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    const customerFilters = [`name.ilike."%${term}%"`];
    for (const candidate of phoneSearchCandidates(query.search ?? "")) {
      customerFilters.push(`phone_normalized.ilike."%${candidate}%"`);
    }
    const { data: matchedCustomers } = await supabase
      .from("customers")
      .select("id")
      .or(customerFilters.join(","))
      .limit(50);
    const customerIds = (matchedCustomers ?? []).map((row) => row.id);
    if (customerIds.length > 0) {
      builder = builder.or(
        `order_number.ilike."%${term}%",customer_id.in.(${customerIds.join(",")})`,
      );
    } else {
      builder = builder.ilike("order_number", `%${term}%`);
    }
  }

  builder = builder.order("due_date", {
    ascending: true,
    nullsFirst: false,
  });

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder.range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = (data ?? []) as OrderRow[];
  const customerMap = new Map<
    string,
    { name: string; phone: string | null }
  >();
  const customerIds = [...new Set(rows.map((row) => row.customer_id))];
  if (customerIds.length > 0) {
    const { data: customers } = await supabase
      .from("customers")
      .select("id, name, phone")
      .in("id", customerIds);
    for (const customer of customers ?? []) {
      customerMap.set(customer.id, {
        name: customer.name,
        phone: customer.phone,
      });
    }
  }

  const financial = context.permissions.has("payments.view");
  const nowMs = now.getTime();

  return {
    items: rows.map((row) => {
      const customer = customerMap.get(row.customer_id);
      const dueMs = row.due_date ? new Date(row.due_date).getTime() : null;
      const isActive = !["COMPLETED", "CANCELLED"].includes(row.order_status);
      return {
        id: row.id,
        order_number: row.order_number,
        customer_id: row.customer_id,
        customer_name: customer?.name ?? "Pelanggan",
        customer_phone: customer?.phone ?? null,
        order_status: row.order_status as OrderStatus,
        payment_status: financial
          ? (row.payment_status as PaymentStatus)
          : null,
        order_date: row.order_date,
        due_date: row.due_date,
        total_amount: financial ? Number(row.total_amount) : null,
        is_overdue: isActive && dueMs !== null && dueMs < nowMs,
        is_due_soon:
          isActive &&
          dueMs !== null &&
          dueMs >= nowMs &&
          dueMs <= nowMs + DUE_SOON_WINDOW_MS,
      };
    }),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function transitionOrderStatus(
  orderId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "workflow.transition");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const input = parseInput(transitionOrderSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("transition_order_status", {
    p_order_id: id,
    p_new_status: input.new_status,
    p_notes: input.notes ?? null,
  });
  if (error) throw mapSupabaseError(error);
  return getOrder(id, context);
}

export async function correctOrderStatus(
  orderId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "workflow.correct");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const input = parseInput(correctOrderStatusSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("correct_order_status", {
    p_order_id: id,
    p_new_status: input.new_status,
    p_reason: input.reason,
  });
  if (error) throw mapSupabaseError(error);
  return getOrder(id, context);
}
