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
import {
  buildQrPayload,
  decryptQrToken,
  encryptQrToken,
  generateQrToken,
  hashQrToken,
} from "@/lib/qr/token";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseJakartaDateTime, jakartaDayRangeToUtc } from "@/lib/utils/date";
import { phoneSearchCandidates } from "@/lib/utils/phone";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import {
  cancelOrderSchema,
  orderCreateSchema,
  orderListQuerySchema,
  orderUpdateSchema,
  recalculateOrderSchema,
  type OrderListQuery,
} from "@/lib/validations/order";
import type {
  Database,
  Json,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PricingType,
  VerificationStatus,
} from "@/types/database.types";

import { getDefaultDueHours, getBusinessProfile } from "./settings.service";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type OrderHistoryRow =
  Database["public"]["Tables"]["order_status_histories"]["Row"];
type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];

export type OrderItemDTO = {
  id: string;
  service_id: string | null;
  service_name_snapshot: string;
  pricing_type_snapshot: PricingType;
  unit_price_snapshot: number | null;
  quantity: number;
  unit: string;
  subtotal: number | null;
  notes: string | null;
};

export type OrderHistoryDTO = {
  id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  changed_by: string;
  changed_by_name: string | null;
  notes: string | null;
  changed_at: string;
};

export type OrderSummaryDTO = {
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
  created_at: string;
};

export type OrderDetailDTO = OrderSummaryDTO & {
  received_by: string;
  received_by_name: string | null;
  estimated_weight: number | null;
  actual_weight: number | null;
  subtotal: number | null;
  discount: number | null;
  additional_charges: number | null;
  notes: string | null;
  internal_notes: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  items: OrderItemDTO[];
  history: OrderHistoryDTO[];
  has_active_qr: boolean;
};

export type OrderReceiptDTO = {
  order: OrderDetailDTO;
  business: Awaited<ReturnType<typeof getBusinessProfile>>;
  payments: Array<{
    id: string;
    payment_number: string;
    payment_method: PaymentMethod;
    amount: number;
    verification_status: VerificationStatus;
    reference_number: string | null;
    received_at: string | null;
  }>;
  net_paid: number;
  remaining: number;
  qr_payload: string | null;
};

export type OrderQrDTO = {
  order_id: string;
  order_number: string;
  payload: string;
  generated_at: string;
};

function canViewFinancials(context: AuthContext): boolean {
  return context.permissions.has("payments.view");
}

function canViewInternalNotes(context: AuthContext): boolean {
  return (
    context.permissions.has("orders.update") ||
    context.permissions.has("orders.correct")
  );
}

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

function mapSummary(
  row: OrderRow,
  customer: { name: string; phone: string | null } | undefined,
  context: AuthContext,
): OrderSummaryDTO {
  const financial = canViewFinancials(context);
  return {
    id: row.id,
    order_number: row.order_number,
    customer_id: row.customer_id,
    customer_name: customer?.name ?? "Pelanggan",
    customer_phone: customer?.phone ?? null,
    order_status: row.order_status,
    payment_status: financial ? row.payment_status : null,
    order_date: row.order_date,
    due_date: row.due_date,
    total_amount: financial ? Number(row.total_amount) : null,
    created_at: row.created_at,
  };
}

function mapItem(row: OrderItemRow, context: AuthContext): OrderItemDTO {
  const financial = canViewFinancials(context);
  return {
    id: row.id,
    service_id: row.service_id,
    service_name_snapshot: row.service_name_snapshot,
    pricing_type_snapshot: row.pricing_type_snapshot,
    unit_price_snapshot: financial ? Number(row.unit_price_snapshot) : null,
    quantity: Number(row.quantity),
    unit: row.unit,
    subtotal: financial ? Number(row.subtotal) : null,
    notes: row.notes,
  };
}

async function fetchCustomerMap(
  customerIds: string[],
): Promise<Map<string, { name: string; phone: string | null }>> {
  const map = new Map<string, { name: string; phone: string | null }>();
  const uniqueIds = [...new Set(customerIds)];
  if (uniqueIds.length === 0) return map;

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("customers")
    .select("id, name, phone")
    .in("id", uniqueIds);

  for (const customer of data ?? []) {
    map.set(customer.id, { name: customer.name, phone: customer.phone });
  }
  return map;
}

async function fetchProfileNameMap(
  profileIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const uniqueIds = [...new Set(profileIds)];
  if (uniqueIds.length === 0) return map;

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", uniqueIds);

  for (const profile of data ?? []) {
    map.set(profile.id, profile.full_name);
  }
  return map;
}

export async function listOrders(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<OrderSummaryDTO>> {
  requirePermission(context, "orders.view");
  const query: OrderListQuery = parseInput(orderListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase.from("orders").select("*", { count: "exact" });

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

  if (query.status) builder = builder.eq("order_status", query.status);
  if (query.payment_status) {
    builder = builder.eq("payment_status", query.payment_status);
  }
  if (query.customer_id) builder = builder.eq("customer_id", query.customer_id);

  const { startIso, endIso } = jakartaDayRangeToUtc(
    query.start_date,
    query.end_date,
  );
  if (startIso) builder = builder.gte("order_date", startIso);
  if (endIso) builder = builder.lt("order_date", endIso);

  const [sortField, sortDirection] = query.sort.split(":") as [
    "order_date" | "due_date" | "total_amount",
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

  const rows = data ?? [];
  const customerMap = await fetchCustomerMap(
    rows.map((row) => row.customer_id),
  );

  return {
    items: rows.map((row) =>
      mapSummary(row, customerMap.get(row.customer_id), context),
    ),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function getOrder(
  id: string,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "orders.view");
  const { id: orderId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!order) {
    throw new AppError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
  }

  const [itemsResult, historyResult, qrResult, customerMap] =
    await Promise.all([
      supabase
        .from("order_items")
        .select("*")
        .eq("order_id", orderId)
        .order("id", { ascending: true }),
      supabase
        .from("order_status_histories")
        .select("*")
        .eq("order_id", orderId)
        .order("changed_at", { ascending: true }),
      supabase
        .from("order_qr_codes")
        .select("id, revoked_at")
        .eq("order_id", orderId)
        .maybeSingle(),
      fetchCustomerMap([order.customer_id]),
    ]);

  if (itemsResult.error) throw mapSupabaseError(itemsResult.error);
  if (historyResult.error) throw mapSupabaseError(historyResult.error);

  const historyRows = (historyResult.data ?? []) as OrderHistoryRow[];
  const profileNameMap = await fetchProfileNameMap([
    order.received_by,
    ...historyRows.map((row) => row.changed_by),
  ]);

  const customer = customerMap.get(order.customer_id);
  const financial = canViewFinancials(context);
  const internal = canViewInternalNotes(context);

  return {
    ...mapSummary(order, customer, context),
    received_by: order.received_by,
    received_by_name: profileNameMap.get(order.received_by) ?? null,
    estimated_weight:
      order.estimated_weight === null ? null : Number(order.estimated_weight),
    actual_weight:
      order.actual_weight === null ? null : Number(order.actual_weight),
    subtotal: financial ? Number(order.subtotal) : null,
    discount: financial ? Number(order.discount) : null,
    additional_charges: financial ? Number(order.additional_charges) : null,
    notes: order.notes,
    internal_notes: internal ? order.internal_notes : null,
    cancellation_reason: order.cancellation_reason,
    cancelled_at: order.cancelled_at,
    items: ((itemsResult.data ?? []) as OrderItemRow[]).map((row) =>
      mapItem(row, context),
    ),
    history: historyRows.map((row) => ({
      id: row.id,
      previous_status: row.previous_status,
      new_status: row.new_status,
      changed_by: row.changed_by,
      changed_by_name: profileNameMap.get(row.changed_by) ?? null,
      notes: row.notes,
      changed_at: row.changed_at,
    })),
    has_active_qr: Boolean(qrResult.data && !qrResult.data.revoked_at),
  };
}

export async function createOrder(
  rawInput: unknown,
  idempotencyKey: string | null | undefined,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "orders.create");
  const input = parseInput(orderCreateSchema, rawInput);
  const key = (idempotencyKey ?? "").trim();

  if (!key) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Header Idempotency-Key wajib diisi.",
      { "Idempotency-Key": ["Idempotency-Key wajib diisi."] },
    );
  }
  if (key.length > 200) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Idempotency-Key terlalu panjang.",
    );
  }

  const orderDate = input.order_date
    ? parseJakartaDateTime(input.order_date)
    : new Date();
  if (!orderDate) {
    throw new AppError("VALIDATION_ERROR", 400, "Tanggal pesanan tidak valid.");
  }

  let dueDate: Date;
  if (input.due_date) {
    const parsedDue = parseJakartaDateTime(input.due_date);
    if (!parsedDue) {
      throw new AppError(
        "VALIDATION_ERROR",
        400,
        "Tanggal jatuh tempo tidak valid.",
      );
    }
    dueDate = parsedDue;
  } else {
    const hours = await getDefaultDueHours();
    dueDate = new Date(orderDate.getTime() + hours * 60 * 60 * 1000);
  }

  const token = generateQrToken();
  const tokenHash = hashQrToken(token);
  let tokenCiphertext: string;
  try {
    tokenCiphertext = encryptQrToken(token);
  } catch {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Konfigurasi keamanan QR belum lengkap.",
    );
  }

  const requestHash = hashRequestPayload(input);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("create_order", {
    p_customer_id: input.customer_id,
    p_order_date: orderDate.toISOString(),
    p_due_date: dueDate.toISOString(),
    p_estimated_weight: input.estimated_weight ?? null,
    p_actual_weight: input.actual_weight ?? null,
    p_discount: input.discount,
    p_additional_charges: input.additional_charges,
    p_notes: input.notes ?? null,
    p_internal_notes: input.internal_notes ?? null,
    p_items: input.items.map((item) => ({
      service_id: item.service_id,
      quantity: item.quantity,
      notes: item.notes ?? null,
    })) as unknown as Json,
    p_qr_token_hash: tokenHash,
    p_qr_token_ciphertext: tokenCiphertext,
    p_idempotency_key: key,
    p_request_hash: requestHash,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  const result = jsonRecord(data);
  const orderId = String(result.order_id);
  return getOrder(orderId, context);
}

export async function updateOrder(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "orders.view");
  const { id: orderId } = parseInput(idParamSchema, { id });
  const input = parseInput(orderUpdateSchema, rawInput);
  const supabase = await createServerSupabaseClient();

  const { data: existing, error: existingError } = await supabase
    .from("orders")
    .select("id, order_status, due_date")
    .eq("id", orderId)
    .maybeSingle();

  if (existingError) {
    throw mapSupabaseError(existingError);
  }
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
  }

  if (existing.order_status === "CANCELLED") {
    throw new AppError(
      "INVALID_TRANSITION",
      422,
      "Pesanan yang dibatalkan tidak dapat diedit.",
    );
  }

  if (existing.order_status === "RECEIVED") {
    requirePermission(context, "orders.update");
  } else {
    requirePermission(context, "orders.correct");
  }

  let dueDateIso: string | null = existing.due_date;
  if (input.due_date !== undefined) {
    const parsedDue = parseJakartaDateTime(input.due_date);
    dueDateIso = parsedDue ? parsedDue.toISOString() : null;
  }

  const { error } = await supabase.rpc("update_order", {
    p_order_id: orderId,
    p_customer_id: input.customer_id,
    p_due_date: dueDateIso,
    p_estimated_weight: input.estimated_weight ?? null,
    p_actual_weight: input.actual_weight ?? null,
    p_discount: input.discount,
    p_additional_charges: input.additional_charges,
    p_notes: input.notes ?? null,
    p_internal_notes: input.internal_notes ?? null,
    p_items: input.items.map((item) => ({
      service_id: item.service_id,
      quantity: item.quantity,
      notes: item.notes ?? null,
    })) as unknown as Json,
    p_reason: input.reason ?? null,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return getOrder(orderId, context);
}

export async function cancelOrder(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<OrderDetailDTO> {
  requirePermission(context, "orders.cancel");
  const { id: orderId } = parseInput(idParamSchema, { id });
  const input = parseInput(cancelOrderSchema, rawInput);
  const supabase = await createServerSupabaseClient();

  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: orderId,
    p_reason: input.reason,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  return getOrder(orderId, context);
}

export async function recalculateOrder(
  id: string,
  rawInput: unknown,
  context: AuthContext,
): Promise<{
  order_id: string;
  subtotal: number;
  total_amount: number;
  payment_status: PaymentStatus;
}> {
  requirePermission(context, "orders.recalculate");
  const { id: orderId } = parseInput(idParamSchema, { id });
  const input = parseInput(recalculateOrderSchema, rawInput);
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase.rpc("recalculate_order", {
    p_order_id: orderId,
    p_reason: input.reason ?? null,
  });

  if (error) {
    throw mapSupabaseError(error);
  }

  const result = jsonRecord(data);
  return {
    order_id: String(result.order_id),
    subtotal: Number(result.subtotal ?? 0),
    total_amount: Number(result.total_amount ?? 0),
    payment_status: String(result.payment_status) as PaymentStatus,
  };
}

export async function getOrderQr(
  id: string,
  context: AuthContext,
): Promise<OrderQrDTO> {
  requirePermission(context, "orders.view");
  requirePermission(context, "payments.view");
  const { id: orderId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, order_number")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError) {
    throw mapSupabaseError(orderError);
  }
  if (!order) {
    throw new AppError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
  }

  const { data: qr, error: qrError } = await supabase
    .from("order_qr_codes")
    .select("token_ciphertext, revoked_at, generated_at")
    .eq("order_id", orderId)
    .maybeSingle();

  if (qrError) {
    throw mapSupabaseError(qrError);
  }
  if (!qr) {
    throw new AppError("NOT_FOUND", 404, "QR pesanan tidak ditemukan.");
  }
  if (qr.revoked_at) {
    throw new AppError(
      "VALIDATION_ERROR",
      422,
      "QR pesanan sudah dicabut dan tidak dapat dicetak.",
    );
  }

  try {
    const token = decryptQrToken(qr.token_ciphertext);
    return {
      order_id: order.id,
      order_number: order.order_number,
      payload: buildQrPayload(token),
      generated_at: qr.generated_at,
    };
  } catch {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Token QR tidak dapat dibaca.",
    );
  }
}

export async function getOrderReceipt(
  id: string,
  context: AuthContext,
): Promise<OrderReceiptDTO> {
  requirePermission(context, "orders.view");
  requirePermission(context, "payments.view");
  const order = await getOrder(id, context);
  const supabase = await createServerSupabaseClient();

  const [business, paymentsResult, qrResult] = await Promise.all([
    getBusinessProfile(),
    supabase
      .from("payments")
      .select(
        "id, payment_number, payment_method, amount, verification_status, reference_number, received_at",
      )
      .eq("order_id", order.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("order_qr_codes")
      .select("token_ciphertext, revoked_at")
      .eq("order_id", order.id)
      .maybeSingle(),
  ]);

  if (paymentsResult.error) {
    throw mapSupabaseError(paymentsResult.error);
  }

  const payments = (paymentsResult.data ?? []) as Array<
    Pick<
      PaymentRow,
      | "id"
      | "payment_number"
      | "payment_method"
      | "amount"
      | "verification_status"
      | "reference_number"
      | "received_at"
    >
  >;

  const paymentIds = payments.map((payment) => payment.id);
  let reversalTotal = 0;
  if (paymentIds.length > 0) {
    const { data: reversals } = await supabase
      .from("payment_reversals")
      .select("amount")
      .in("payment_id", paymentIds);
    reversalTotal = (reversals ?? []).reduce(
      (sum, reversal) => sum + Number(reversal.amount),
      0,
    );
  }

  const verifiedTotal = payments
    .filter((payment) => payment.verification_status === "VERIFIED")
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  const netPaid = Math.max(verifiedTotal - reversalTotal, 0);
  const totalAmount = order.total_amount ?? 0;

  let qrPayload: string | null = null;
  if (qrResult.data && !qrResult.data.revoked_at) {
    try {
      qrPayload = buildQrPayload(decryptQrToken(qrResult.data.token_ciphertext));
    } catch {
      qrPayload = null;
    }
  }

  return {
    order,
    business,
    payments: payments.map((payment) => ({
      id: payment.id,
      payment_number: payment.payment_number,
      payment_method: payment.payment_method,
      amount: Number(payment.amount),
      verification_status: payment.verification_status,
      reference_number: payment.reference_number,
      received_at: payment.received_at,
    })),
    net_paid: netPaid,
    remaining: Math.max(totalAmount - netPaid, 0),
    qr_payload: qrPayload,
  };
}
