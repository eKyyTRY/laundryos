import { getApiAuth } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { verifyPayment } from "@/services/payment.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("payments.verify");
    const { id } = await params;
    const result = await verifyPayment(id, context);
    return ok(result, "Pembayaran berhasil diverifikasi.");
  } catch (error) {
    return fail(error);
  }
}
