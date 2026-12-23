import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth, getQueryObject, readJsonBody } from "@/lib/api/handler";
import {
  createCustomer,
  listCustomers,
} from "@/services/customer.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("customers.view");
    const result = await listCustomers(getQueryObject(request), context);
    return ok(result.items, "Daftar pelanggan berhasil diambil.", result.meta);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("customers.manage");
    const body = await readJsonBody(request);
    const customer = await createCustomer(body, context);
    return created(customer, "Pelanggan berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
