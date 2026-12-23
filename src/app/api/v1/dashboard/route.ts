import { getApiAuth } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { getDashboardView } from "@/services/report.service";

export async function GET() {
  try {
    const context = await getApiAuth("dashboard.view");
    const view = await getDashboardView(context);
    return ok(view, "Ringkasan dasbor berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}
