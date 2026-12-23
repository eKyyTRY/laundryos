import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { getEmployeeActivity } from "@/services/employee.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("employees.view");
    const { id } = await params;
    const result = await getEmployeeActivity(
      id,
      getQueryObject(request),
      context,
    );
    return ok(
      { items: result.items, summary: result.summary },
      "Aktivitas karyawan berhasil diambil.",
      result.meta,
    );
  } catch (error) {
    return fail(error);
  }
}
