import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { correctOrderStatus } from "@/services/workflow.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("workflow.correct");
    const { id } = await params;
    const body = await readJsonBody(request);
    const order = await correctOrderStatus(id, body, context);
    return ok(order, "Status pesanan berhasil dikoreksi.");
  } catch (error) {
    return fail(error);
  }
}
