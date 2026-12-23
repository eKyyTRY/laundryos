import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { markAllNotificationsRead } from "@/services/notification.service";

export async function POST() {
  try {
    const context = await getApiAuth("notifications.view");
    const result = await markAllNotificationsRead(context);
    return ok(result, "Semua notifikasi ditandai sudah dibaca.");
  } catch (error) {
    return fail(error);
  }
}
