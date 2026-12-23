import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import {
  getService,
  updateService,
} from "@/services/service-catalog.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("services.view");
    const { id } = await params;
    const service = await getService(id, context);
    return ok(service, "Detail layanan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("services.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const service = await updateService(id, body, context);
    return ok(service, "Layanan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
