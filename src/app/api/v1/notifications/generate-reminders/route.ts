import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { generateOrderReminders } from "@/services/notification.service";

export async function POST() {
  try {
    const context = await getApiAuth("notifications.view");
    const result = await generateOrderReminders(context);
    return ok(result, "Pengingat jatuh tempo diperiksa.");
  } catch (error) {
    return fail(error);
  }
}
