import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { getEmployee, updateEmployee } from "@/services/employee.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("employees.view");
    const { id } = await params;
    const employee = await getEmployee(id, context);
    return ok(employee, "Detail karyawan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("employees.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const employee = await updateEmployee(id, body, context);
    return ok(employee, "Karyawan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
