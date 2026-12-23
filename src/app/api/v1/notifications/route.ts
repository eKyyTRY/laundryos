import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { listNotifications } from "@/services/notification.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("notifications.view");
    const result = await listNotifications(getQueryObject(request), context);
    return ok(
      result.items,
      "Daftar notifikasi berhasil diambil.",
      result.meta,
    );
  } catch (error) {
    return fail(error);
  }
}
