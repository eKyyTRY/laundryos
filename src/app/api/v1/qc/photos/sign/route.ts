import { fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { getQcPhotoSignedUrl } from "@/services/quality-control.service";

export async function GET(request: Request) {
  try {
    const context = await getApiAuth("qc.view");
    const path = new URL(request.url).searchParams.get("path") ?? "";
    const result = await getQcPhotoSignedUrl(path, context);
    return ok(result, "Tautan foto berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}
