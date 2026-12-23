import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import { setCustomerStatus } from "@/services/customer.service";
import { parseInput } from "@/lib/validation";
import { customerStatusSchema } from "@/lib/validations/customer";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("customers.manage");
    const { id } = await params;
    const body = parseInput(customerStatusSchema, await readJsonBody(request));
    const result = await setCustomerStatus(id, body.is_active, context);
    return ok(result, "Status pelanggan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
