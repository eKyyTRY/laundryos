import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { listAuditLogs } from "@/services/report.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("audit.view");
    const result = await listAuditLogs(getQueryObject(request), context);
    return ok(result.items, "Audit log berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}
