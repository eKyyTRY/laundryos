import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { getOrder, updateOrder } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.view");
    const { id } = await params;
    const order = await getOrder(id, context);
    return ok(order, "Detail pesanan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.view");
    const { id } = await params;
    const body = await readJsonBody(request);
    const order = await updateOrder(id, body, context);
    return ok(order, "Pesanan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
