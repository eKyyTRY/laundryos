import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { resolveQr } from "@/services/qr.service";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qr.scan");
    const { token } = await params;
    const order = await resolveQr(decodeURIComponent(token), context);
    return ok(order, "Pesanan berhasil ditemukan.");
  } catch (error) {
    return fail(error);
  }
}
