import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { rotateOrderQr } from "@/services/qr.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.update");
    const { id } = await params;
    const result = await rotateOrderQr(id, context);
    return ok(result, "QR pesanan berhasil dirotasi.");
  } catch (error) {
    return fail(error);
  }
}
