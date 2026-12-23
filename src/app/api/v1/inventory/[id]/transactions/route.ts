import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { created, fail } from "@/lib/api/response";
import { recordInventoryTransaction } from "@/services/inventory.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("inventory.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const result = await recordInventoryTransaction(id, body, context);
    return created(result, "Transaksi stok berhasil dicatat.");
  } catch (error) {
    return fail(error);
  }
}
