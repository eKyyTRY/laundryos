import { getApiAuth } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { listLowStockItems } from "@/services/inventory.service";

export async function GET() {
  try {
    const context = await getApiAuth("inventory.view");
    const items = await listLowStockItems(context);
    return ok(items, "Daftar peringatan stok minimum berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}
