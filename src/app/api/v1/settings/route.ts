import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { getSettings, updateSettings } from "@/services/settings.service";

export async function GET() {
  try {
    await getApiAuth("settings.view");
    const settings = await getSettings();
    return ok(settings, "Pengaturan bisnis berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getApiAuth("settings.manage");
    const body = await readJsonBody(request);
    const result = await updateSettings(body, context);
    return ok(result, "Pengaturan bisnis berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
