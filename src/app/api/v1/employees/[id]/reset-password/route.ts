import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getRequestOrigin } from "@/lib/api/handler";
import { resetEmployeePassword } from "@/services/employee.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("employees.manage");
    const { id } = await params;
    await resetEmployeePassword(id, context, getRequestOrigin(request));
    return ok(
      { sent: true },
      "Tautan reset password telah dikirim ke email karyawan.",
    );
  } catch (error) {
    return fail(error);
  }
}
