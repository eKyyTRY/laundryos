import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { listPayments } from "@/services/payment.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("payments.view");
    const result = await listPayments(getQueryObject(request), context);
    return ok(result.items, "Daftar pembayaran berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}
