import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { parseInput } from "@/lib/validation";
import { reportTypeSchema } from "@/lib/validations/report";
import { getReportView, reportPermissionFor } from "@/services/report.service";

type RouteContext = { params: Promise<{ type: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { type: rawType } = await params;
    const type = parseInput(reportTypeSchema, rawType);
    const context = await getApiAuth(reportPermissionFor(type));
    const view = await getReportView(type, getQueryObject(request), context);
    return ok(view, "Laporan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}
