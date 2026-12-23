import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import {
  getCustomer,
  updateCustomer,
} from "@/services/customer.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("customers.view");
    const { id } = await params;
    const customer = await getCustomer(id, context);
    return ok(customer, "Detail pelanggan berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("customers.manage");
    const { id } = await params;
    const body = await readJsonBody(request);
    const customer = await updateCustomer(id, body, context);
    return ok(customer, "Pelanggan berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
