import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import {
  createService,
  listServices,
} from "@/services/service-catalog.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("services.view");
    const result = await listServices(getQueryObject(request), context);
    return ok(result.items, "Daftar layanan berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("services.manage");
    const body = await readJsonBody(request);
    const service = await createService(body, context);
    return created(service, "Layanan berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
