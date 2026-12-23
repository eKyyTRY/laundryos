import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { getCustomer } from "@/services/customer.service";
import { listOrders } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("customers.view");
    const { id } = await params;
    await getCustomer(id, context);
    const query = getQueryObject(request);
    const result = await listOrders(
      { ...query, customer_id: id },
      context,
    );
    return ok(
      result.items,
      "Riwayat pesanan pelanggan berhasil diambil.",
      result.meta,
    );
  } catch (error) {
    return fail(error);
  }
}
