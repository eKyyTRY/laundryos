import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { getOrderQr } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.view");
    const { id } = await params;
    const qr = await getOrderQr(id, context);
    return ok(qr, "QR pesanan berhasil disiapkan.");
  } catch (error) {
    return fail(error);
  }
}
