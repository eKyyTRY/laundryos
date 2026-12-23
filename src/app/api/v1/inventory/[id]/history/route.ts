import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { listInventoryHistory } from "@/services/inventory.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("inventory.view");
    const { id } = await params;
    const result = await listInventoryHistory(
      id,
      getQueryObject(request),
      context,
    );
    return ok(result.items, "Riwayat stok berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}
