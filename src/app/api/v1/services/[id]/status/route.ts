import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { setServiceStatus } from "@/services/service-catalog.service";
import { parseInput } from "@/lib/validation";
import { serviceStatusSchema } from "@/lib/validations/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("services.manage");
    const { id } = await params;
    const body = parseInput(serviceStatusSchema, await readJsonBody(request));
    const service = await setServiceStatus(id, body.is_active, context);
    return ok(service, "Status layanan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
