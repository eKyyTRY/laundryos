import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { revokeOrderQr } from "@/services/qr.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("orders.correct");
    const { id } = await params;
    const result = await revokeOrderQr(id, context);
    return ok(result, "QR pesanan berhasil dicabut.");
  } catch (error) {
    return fail(error);
  }
}
