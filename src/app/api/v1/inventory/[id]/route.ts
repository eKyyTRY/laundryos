import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import {
  getInventoryItem,
  saveInventoryItem,
} from "@/services/inventory.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("inventory.view");
    const { id } = await params;
    const item = await getInventoryItem(id, context);
    return ok(item, "Detail item inventaris berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("inventory.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const item = await saveInventoryItem(id, body, context);
    return ok(item, "Item inventaris berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
