import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import { createOrder, listOrders } from "@/services/order.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("orders.view");
    const result = await listOrders(getQueryObject(request), context);
    return ok(result.items, "Daftar pesanan berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("orders.create");
    const body = await readJsonBody(request);
    const idempotencyKey = request.headers.get("idempotency-key");
    const order = await createOrder(body, idempotencyKey, context);
    return created(order, "Pesanan berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
