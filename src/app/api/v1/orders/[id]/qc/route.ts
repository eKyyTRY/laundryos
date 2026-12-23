import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import {
  getQualityCheckByOrder,
  startQualityCheck,
} from "@/services/quality-control.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qc.view");
    const { id } = await params;
    const check = await getQualityCheckByOrder(id, context);
    return ok(check, "Pemeriksaan QC berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qc.perform");
    const { id } = await params;
    const check = await startQualityCheck(id, context);
    return created(check, "Pemeriksaan QC berhasil dimulai.");
  } catch (error) {
    return fail(error);
  }
}
