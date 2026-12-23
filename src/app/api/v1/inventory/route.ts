import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import { created, fail, ok } from "@/lib/api/response";
import {
  listInventoryItems,
  saveInventoryItem,
} from "@/services/inventory.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("inventory.view");
    const result = await listInventoryItems(getQueryObject(request), context);
    return ok(result.items, "Daftar item inventaris berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("inventory.manage");
    const body = await readJsonBody(request);
    const item = await saveInventoryItem(null, body, context);
    return created(item, "Item inventaris berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
