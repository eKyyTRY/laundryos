import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { created, fail } from "@/lib/api/response";
import { reversePayment } from "@/services/payment.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("payments.reverse");
    const { id } = await params;
    const body = await readJsonBody(request);
    const result = await reversePayment(
      id,
      body,
      request.headers.get("idempotency-key"),
      context,
    );
    return created(result, "Reversal pembayaran berhasil dicatat.");
  } catch (error) {
    return fail(error);
  }
}
