import { getApiAuth, readOptionalJsonBody } from "@/lib/api/handler";
import { created, fail, ok } from "@/lib/api/response";
import {
  listInventoryCategories,
  saveInventoryCategory,
} from "@/services/inventory.service";

export async function GET() {
  try {
    const context = await getApiAuth("inventory.view");
    const categories = await listInventoryCategories(context);
    return ok(categories, "Daftar kategori inventaris berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("inventory.manage");
    const body = await readOptionalJsonBody(request);
    const category = await saveInventoryCategory(null, body, context);
    return created(category, "Kategori inventaris berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getApiAuth("inventory.manage");
    const body = (await readOptionalJsonBody(request)) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    const category = await saveInventoryCategory(id || null, body, context);
    return ok(category, "Kategori inventaris berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
