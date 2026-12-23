import { fail, ok } from "@/lib/api/response";
import {
  getApiAuth,
  readOptionalJsonBody,
} from "@/lib/api/handler";
import { recalculateOrder } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.recalculate");
    const { id } = await params;
    const body = await readOptionalJsonBody(request);
    const result = await recalculateOrder(id, body, context);
    return ok(result, "Total pesanan berhasil dihitung ulang.");
  } catch (error) {
    return fail(error);
  }
}
