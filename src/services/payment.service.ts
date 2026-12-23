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
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { jakartaDayRangeToUtc } from "@/lib/utils/date";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  paymentCreateSchema,
  paymentListQuerySchema,
  paymentRejectSchema,
  paymentReverseSchema,
  type PaymentCreateInput,
  type PaymentListQuery,
} from "@/lib/validations/payment";
import type {
  Database,
  Json,
  PaymentMethod,
  VerificationStatus,
} from "@/types/database.types";

type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];
type ReversalRow = Database["public"]["Tables"]["payment_reversals"]["Row"];

export type PaymentDTO = {
  id: string;
  order_id: string;
  order_number: string | null;
  customer_name: string | null;
  payment_number: string;
  payment_method: PaymentMethod;
  amount: number;
  reference_number: string | null;
  verification_status: VerificationStatus;
  received_at: string | null;
  verified_by: string | null;
  verified_by_name: string | null;
  notes: string | null;
  reversed_amount: number;
  created_at: string;
};

export type PaymentActionResult = {
  payment_id: string;
  payment_number: string;
  verification_status: VerificationStatus;
  payment_status: string;
  net_paid: number;
};

export type PaymentReversalResult = {
  reversal_id: string;
  payment_id: string;
  payment_number: string;
  amount: number;
  payment_status: string;
  net_paid: number;
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

function requireIdempotencyKey(value: string | null | undefined): string {
  const key = (value ?? "").trim();
  if (!key) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Header Idempotency-Key wajib diisi.",
    );
  }
  if (key.length > 200) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Idempotency-Key terlalu panjang.",
    );
  }
  return key;
}

async function fetchReversedMap(
  paymentIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const uniqueIds = [...new Set(paymentIds)];
  if (uniqueIds.length === 0) return map;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("payment_reversals")
    .select("payment_id, amount")
    .in("payment_id", uniqueIds);
  if (error) throw mapSupabaseError(error);
  for (const row of (data ?? []) as Pick<ReversalRow, "payment_id" | "amount">[]) {
    map.set(row.payment_id, (map.get(row.payment_id) ?? 0) + Number(row.amount));
  }
  return map;
}

async function mapPayments(
  rows: PaymentRow[],
): Promise<PaymentDTO[]> {
  if (rows.length === 0) return [];
  const supabase = await createServerSupabaseClient();
  const orderIds = [...new Set(rows.map((row) => row.order_id))];
  const verifierIds = [
    ...new Set(
      rows
        .map((row) => row.verified_by)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const reversedMap = await fetchReversedMap(rows.map((row) => row.id));

  const [ordersResult, profilesResult] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_number, customer_id")
      .in("id", orderIds),
    verifierIds.length > 0
      ? supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", verifierIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (ordersResult.error) throw mapSupabaseError(ordersResult.error);
  if (profilesResult.error) throw mapSupabaseError(profilesResult.error);

  const orderMap = new Map(
    (ordersResult.data ?? []).map((row) => [row.id, row]),
  );
  const customerIds = [
    ...new Set(
      (ordersResult.data ?? [])
        .map((row) => row.customer_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: customerRows, error: customerError } =
    customerIds.length > 0
      ? await supabase
          .from("customers")
          .select("id, name")
          .in("id", customerIds)
      : { data: [], error: null };
  if (customerError) throw mapSupabaseError(customerError);
  const customerMap = new Map(
    (customerRows ?? []).map((row) => [row.id, row.name]),
  );
  const profileMap = new Map(
    (profilesResult.data ?? []).map((row) => [row.id, row.full_name]),
  );

  return rows.map((row) => {
    const order = orderMap.get(row.order_id);
    return {
      id: row.id,
      order_id: row.order_id,
      order_number: order?.order_number ?? null,
      customer_name: order ? (customerMap.get(order.customer_id) ?? null) : null,
      payment_number: row.payment_number,
      payment_method: row.payment_method as PaymentMethod,
      amount: Number(row.amount),
      reference_number: row.reference_number,
      verification_status: row.verification_status as VerificationStatus,
      received_at: row.received_at,
      verified_by: row.verified_by,
      verified_by_name: row.verified_by
        ? (profileMap.get(row.verified_by) ?? null)
        : null,
      notes: row.notes,
      reversed_amount: reversedMap.get(row.id) ?? 0,
      created_at: row.created_at,
    };
  });
}

export async function listPayments(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<PaymentDTO>> {
  requirePermission(context, "payments.view");
  const query: PaymentListQuery = parseInput(paymentListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase
    .from("payments")
    .select("*", { count: "exact" });

  if (query.order_id) builder = builder.eq("order_id", query.order_id);
  if (query.payment_method) {
    builder = builder.eq("payment_method", query.payment_method);
  }
  if (query.verification_status) {
    builder = builder.eq("verification_status", query.verification_status);
  }
  if (query.customer_id) {
    const { data: customerOrders, error: orderError } = await supabase
      .from("orders")
      .select("id")
      .eq("customer_id", query.customer_id);
    if (orderError) throw mapSupabaseError(orderError);
    const orderIds = (customerOrders ?? []).map((row) => row.id);
    if (orderIds.length === 0) {
      return {
        items: [],
        meta: buildPaginationMeta(query.page, query.limit, 0),
      };
    }
    builder = builder.in("order_id", orderIds);
  }

  const term = query.search ? sanitizeSearchTerm(query.search) : "";
  if (term) {
    builder = builder.or(
      `payment_number.ilike."%${term}%",reference_number.ilike."%${term}%"`,
    );
  }

  const { startIso, endIso } = jakartaDayRangeToUtc(
    query.start_date,
    query.end_date,
  );
  if (startIso) builder = builder.gte("created_at", startIso);
  if (endIso) builder = builder.lt("created_at", endIso);

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw mapSupabaseError(error);

  const rows = (data ?? []) as PaymentRow[];
  return {
    items: await mapPayments(rows),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function listOrderPayments(
  orderId: string,
  context: AuthContext,
): Promise<PaymentDTO[]> {
  requirePermission(context, "payments.view");
  const { id } = parseInput(idParamSchema, { id: orderId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("order_id", id)
    .order("created_at", { ascending: false });
  if (error) throw mapSupabaseError(error);
  return mapPayments((data ?? []) as PaymentRow[]);
}

export async function createPayment(
  orderId: string,
  rawInput: unknown,
  idempotencyKey: string | null | undefined,
  context: AuthContext,
): Promise<PaymentActionResult> {
  requirePermission(context, "payments.manage");
  enforceRateLimit(`payment-create:${context.userId}`, {
    limit: 30,
    windowMs: 60_000,
  });
  const { id } = parseInput(idParamSchema, { id: orderId });
  const input: PaymentCreateInput = parseInput(paymentCreateSchema, rawInput);
  const key = requireIdempotencyKey(idempotencyKey);
  const requestHash = hashRequestPayload({ order_id: id, ...input });

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("create_payment", {
    p_order_id: id,
    p_payment_method: input.payment_method,
    p_amount: input.amount,
    p_reference_number: input.reference_number ?? null,
    p_notes: input.notes ?? null,
    p_idempotency_key: key,
    p_request_hash: requestHash,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    payment_id: String(record.payment_id),
    payment_number: String(record.payment_number),
    verification_status: String(
      record.verification_status,
    ) as VerificationStatus,
    payment_status: String(record.payment_status),
    net_paid: Number(record.net_paid ?? 0),
  };
}

export async function verifyPayment(
  paymentId: string,
  context: AuthContext,
): Promise<PaymentActionResult> {
  requirePermission(context, "payments.verify");
  enforceRateLimit(`payment-verify:${context.userId}`, {
    limit: 60,
    windowMs: 60_000,
  });
  const { id } = parseInput(idParamSchema, { id: paymentId });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("verify_payment", {
    p_payment_id: id,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    payment_id: String(record.payment_id),
    payment_number: String(record.payment_number),
    verification_status: String(
      record.verification_status,
    ) as VerificationStatus,
    payment_status: String(record.payment_status),
    net_paid: Number(record.net_paid ?? 0),
  };
}

export async function rejectPayment(
  paymentId: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<PaymentActionResult> {
  requirePermission(context, "payments.verify");
  enforceRateLimit(`payment-reject:${context.userId}`, {
    limit: 60,
    windowMs: 60_000,
  });
  const { id } = parseInput(idParamSchema, { id: paymentId });
  const input = parseInput(paymentRejectSchema, rawInput);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("reject_payment", {
    p_payment_id: id,
    p_reason: input.reason,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    payment_id: String(record.payment_id),
    payment_number: String(record.payment_number),
    verification_status: String(
      record.verification_status,
    ) as VerificationStatus,
    payment_status: String(record.payment_status),
    net_paid: 0,
  };
}

export async function reversePayment(
  paymentId: string,
  rawInput: unknown,
  idempotencyKey: string | null | undefined,
  context: AuthContext,
): Promise<PaymentReversalResult> {
  requirePermission(context, "payments.reverse");
  enforceRateLimit(`payment-reverse:${context.userId}`, {
    limit: 10,
    windowMs: 60_000,
  });
  const { id } = parseInput(idParamSchema, { id: paymentId });
  const input = parseInput(paymentReverseSchema, rawInput);
  const key = requireIdempotencyKey(idempotencyKey);
  const requestHash = hashRequestPayload({ payment_id: id, ...input });

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("reverse_payment", {
    p_payment_id: id,
    p_amount: input.amount,
    p_reason: input.reason,
    p_idempotency_key: key,
    p_request_hash: requestHash,
  });
  if (error) throw mapSupabaseError(error);
  const record = jsonRecord(data);
  return {
    reversal_id: String(record.reversal_id),
    payment_id: String(record.payment_id),
    payment_number: String(record.payment_number),
    amount: Number(record.amount),
    payment_status: String(record.payment_status),
    net_paid: Number(record.net_paid ?? 0),
  };
}
