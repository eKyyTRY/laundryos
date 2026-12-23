import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { rejectPayment } from "@/services/payment.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("payments.verify");
    const { id } = await params;
    const body = await readJsonBody(request);
    const result = await rejectPayment(id, body, context);
    return ok(result, "Pembayaran berhasil ditolak.");
  } catch (error) {
    return fail(error);
  }
}
