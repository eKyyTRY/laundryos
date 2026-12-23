import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { fail, ok } from "@/lib/api/response";
import { getExpense, saveExpense } from "@/services/expense.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("expenses.view");
    const { id } = await params;
    const expense = await getExpense(id, context);
    return ok(expense, "Detail pengeluaran berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("expenses.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const expense = await saveExpense(id, body, context);
    return ok(expense, "Pengeluaran berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
