import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { cancelOrder } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.cancel");
    const { id } = await params;
    const body = await readJsonBody(request);
    const order = await cancelOrder(id, body, context);
    return ok(order, "Pesanan berhasil dibatalkan.");
  } catch (error) {
    return fail(error);
  }
}
