import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { getOrderReceipt } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.view");
    const { id } = await params;
    const receipt = await getOrderReceipt(id, context);
    return ok(receipt, "Nota pesanan berhasil disiapkan.");
  } catch (error) {
    return fail(error);
  }
}
