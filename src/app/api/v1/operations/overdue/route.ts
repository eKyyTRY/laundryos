import { fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { listQueueOrders } from "@/services/workflow.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("workflow.view");
    const result = await listQueueOrders(
      { ...getQueryObject(request), scope: "overdue" },
      context,
    );
    return ok(result.items, "Daftar pesanan terlambat berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}
