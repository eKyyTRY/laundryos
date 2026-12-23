import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { listQueueOrders } from "@/services/workflow.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("workflow.view");
    const result = await listQueueOrders(getQueryObject(request), context);
    return ok(result.items, "Antrean operasional berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}
