import "server-only";

import { requirePermission } from "@/lib/auth/authorize";
import type { AuthContext } from "@/lib/auth/context";
import { AppError } from "@/lib/errors";
import {
  buildPaginationMeta,
  paginationRange,
  type Paginated,
} from "@/lib/pagination";
import { mapSupabaseError } from "@/lib/rpc";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";
import { idParamSchema } from "@/lib/validations/common";
import { notificationListQuerySchema } from "@/lib/validations/notification";
import type { Database, Json } from "@/types/database.types";

type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];

export type NotificationDTO = {
  id: string;
  type: string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
};

function mapNotification(row: NotificationRow): NotificationDTO {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    is_read: row.is_read,
    created_at: row.created_at,
  };
}

export async function listNotifications(
  rawQuery: unknown,
  context: AuthContext,
): Promise<Paginated<NotificationDTO>> {
  requirePermission(context, "notifications.view");
  const query = parseInput(notificationListQuerySchema, rawQuery);
  const supabase = await createServerSupabaseClient();

  let builder = supabase
    .from("notifications")
    .select("*", { count: "exact" })
    .eq("recipient_id", context.userId);

  if (query.unread === "true") {
    builder = builder.eq("is_read", false);
  }

  builder = builder.order("created_at", { ascending: false });

  const { from, to } = paginationRange(query.page, query.limit);
  const { data, error, count } = await builder.range(from, to);
  if (error) throw mapSupabaseError(error);

  return {
    items: (data ?? []).map(mapNotification),
    meta: buildPaginationMeta(query.page, query.limit, count ?? 0),
  };
}

export async function countUnreadNotifications(
  context: AuthContext,
): Promise<number> {
  requirePermission(context, "notifications.view");
  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", context.userId)
    .eq("is_read", false);
  if (error) throw mapSupabaseError(error);
  return count ?? 0;
}

export async function markNotificationRead(
  id: string,
  context: AuthContext,
): Promise<NotificationDTO> {
  requirePermission(context, "notifications.view");
  const { id: notificationId } = parseInput(idParamSchema, { id });
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", notificationId)
    .eq("recipient_id", context.userId)
    .select("*")
    .maybeSingle();
  if (error) throw mapSupabaseError(error);
  if (!data) {
    throw new AppError("NOT_FOUND", 404, "Notifikasi tidak ditemukan.");
  }
  return mapNotification(data);
}

export async function markAllNotificationsRead(
  context: AuthContext,
): Promise<{ updated: number }> {
  requirePermission(context, "notifications.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("recipient_id", context.userId)
    .eq("is_read", false)
    .select("id");
  if (error) throw mapSupabaseError(error);
  return { updated: data?.length ?? 0 };
}

export async function generateOrderReminders(
  context: AuthContext,
): Promise<{ due_soon: number; overdue: number }> {
  requirePermission(context, "notifications.view");
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("generate_order_reminders");
  if (error) throw mapSupabaseError(error);
  const record =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, Json | undefined>)
      : {};
  return {
    due_soon: Number(record.due_soon ?? 0),
    overdue: Number(record.overdue ?? 0),
  };
}
