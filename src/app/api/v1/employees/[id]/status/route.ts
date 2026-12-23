import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { setEmployeeStatus } from "@/services/employee.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("employees.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const employee = await setEmployeeStatus(id, body, context);
    return ok(
      employee,
      employee.is_active
        ? "Karyawan berhasil diaktifkan."
        : "Karyawan berhasil dinonaktifkan.",
    );
  } catch (error) {
    return fail(error);
  }
}
