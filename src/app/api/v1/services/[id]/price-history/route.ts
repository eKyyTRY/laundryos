import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { getServicePriceHistory } from "@/services/service-catalog.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("services.view");
    const { id } = await params;
    const result = await getServicePriceHistory(
      id,
      getQueryObject(request),
      context,
    );
    return ok(
      result.items,
      "Histori harga layanan berhasil diambil.",
      result.meta,
    );
  } catch (error) {
    return fail(error);
  }
}
