import { getApiAuth, readOptionalJsonBody } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import {
  getNegativeStockPolicy,
  setNegativeStockPolicy,
} from "@/services/inventory.service";

export async function GET() {
  try {
    const context = await getApiAuth("inventory.view");
    const allow = await getNegativeStockPolicy(context);
    return ok({ allow_negative_stock: allow }, "Kebijakan stok berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getApiAuth("settings.manage");
    const body = (await readOptionalJsonBody(request)) as Record<string, unknown>;
    const allow = body.allow === true || body.allow === "true";
    const result = await setNegativeStockPolicy(allow, context);
    return ok(
      { allow_negative_stock: result.allow },
      "Kebijakan stok negatif berhasil diperbarui.",
    );
  } catch (error) {
    return fail(error);
  }
}
