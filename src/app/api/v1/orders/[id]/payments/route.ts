import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { created, fail, ok } from "@/lib/api/response";
import {
  createPayment,
  listOrderPayments,
} from "@/services/payment.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("payments.view");
    const { id } = await params;
    const payments = await listOrderPayments(id, context);
    return ok(payments, "Daftar pembayaran pesanan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("payments.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const result = await createPayment(
      id,
      body,
      request.headers.get("idempotency-key"),
      context,
    );
    return created(result, "Pembayaran berhasil dicatat.");
  } catch (error) {
    return fail(error);
  }
}
