import { getApiAuth, readOptionalJsonBody } from "@/lib/api/handler";
import { created, fail, ok } from "@/lib/api/response";
import { listSuppliers, saveSupplier } from "@/services/inventory.service";

export async function GET() {
  try {
    const context = await getApiAuth("inventory.view");
    const suppliers = await listSuppliers(context);
    return ok(suppliers, "Daftar supplier berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("inventory.manage");
    const body = await readOptionalJsonBody(request);
    const supplier = await saveSupplier(null, body, context);
    return created(supplier, "Supplier berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getApiAuth("inventory.manage");
    const body = (await readOptionalJsonBody(request)) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    const supplier = await saveSupplier(id || null, body, context);
    return ok(supplier, "Supplier berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
