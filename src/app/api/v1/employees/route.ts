import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import {
  createEmployee,
  listEmployees,
} from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("employees.view");
    const result = await listEmployees(getQueryObject(request), context);
    return ok(result.items, "Daftar karyawan berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("employees.manage");
    const body = await readJsonBody(request);
    const employee = await createEmployee(body, context);
    return created(employee, "Karyawan berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
