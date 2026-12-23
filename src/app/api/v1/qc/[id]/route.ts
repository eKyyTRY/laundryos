import { fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import {
  getQualityCheckById,
  submitQualityCheck,
} from "@/services/quality-control.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qc.view");
    const { id } = await params;
    const check = await getQualityCheckById(id, context);
    return ok(check, "Pemeriksaan QC berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qc.perform");
    const { id } = await params;
    const body = await readJsonBody(request);
    const check = await submitQualityCheck(id, body, context);
    return ok(
      check,
      check.status === "PASSED"
        ? "Quality control lulus."
        : "Quality control gagal dan tercatat.",
    );
  } catch (error) {
    return fail(error);
  }
}
