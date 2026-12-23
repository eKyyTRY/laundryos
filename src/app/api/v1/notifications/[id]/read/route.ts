import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { markNotificationRead } from "@/services/notification.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("notifications.view");
    const { id } = await params;
    const notification = await markNotificationRead(id, context);
    return ok(notification, "Notifikasi ditandai sudah dibaca.");
  } catch (error) {
    return fail(error);
  }
}
