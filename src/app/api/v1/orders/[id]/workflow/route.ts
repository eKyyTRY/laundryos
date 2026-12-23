import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { getOrder } from "@/services/order.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("workflow.view");
    const { id } = await params;
    const order = await getOrder(id, context);
    return ok(order, "Status workflow berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}
