import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import { created, fail, ok } from "@/lib/api/response";
import { listExpenses, saveExpense } from "@/services/expense.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("expenses.view");
    const result = await listExpenses(getQueryObject(request), context);
    return ok(result.items, "Daftar pengeluaran berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("expenses.create");
    const body = await readJsonBody(request);
    const expense = await saveExpense(
      null,
      body,
      context,
      request.headers.get("idempotency-key"),
    );
    return created(expense, "Pengeluaran berhasil dicatat.");
  } catch (error) {
    return fail(error);
  }
}
