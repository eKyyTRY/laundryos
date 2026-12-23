import "server-only";

import { AppError } from "@/lib/errors";
import { mapSupabaseError } from "@/lib/rpc";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database.types";

export type MaintenanceResult = {
  reminders: {
    due_soon: number;
    overdue: number;
    recipients: number;
    hours: number;
  };
  cleanup: {
    deleted: number;
  };
};

function jsonRecord(value: Json | null): Record<string, Json | undefined> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>;
  }
  throw new AppError("INTERNAL_ERROR", 500, "Respons server tidak valid.");
}

/**
 * Job terjadwal (cron) yang memakai service role setelah diverifikasi
 * CRON_SECRET di route. Kedua RPC bersifat idempotent.
 */
export async function runScheduledMaintenance(): Promise<MaintenanceResult> {
  const admin = createAdminSupabaseClient();

  const { data: reminderData, error: reminderError } = await admin.rpc(
    "generate_all_order_reminders",
  );
  if (reminderError) throw mapSupabaseError(reminderError);
  const reminder = jsonRecord(reminderData);

  const { data: cleanupData, error: cleanupError } = await admin.rpc(
    "cleanup_expired_idempotency_keys",
  );
  if (cleanupError) throw mapSupabaseError(cleanupError);
  const cleanup = jsonRecord(cleanupData);

  return {
    reminders: {
      due_soon: Number(reminder.due_soon ?? 0),
      overdue: Number(reminder.overdue ?? 0),
      recipients: Number(reminder.recipients ?? 0),
      hours: Number(reminder.hours ?? 24),
    },
    cleanup: {
      deleted: Number(cleanup.deleted ?? 0),
    },
  };
}
