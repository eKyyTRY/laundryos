import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { cancelExpense } from "@/services/expense.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("expenses.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const result = await cancelExpense(id, body, context);
    return ok(result, "Pengeluaran berhasil dibatalkan.");
  } catch (error) {
    return fail(error);
  }
}
