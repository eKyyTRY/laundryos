import { created, fail } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { uploadQcPhoto } from "@/services/quality-control.service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const context = await getApiAuth("qc.perform");
    const { id } = await params;
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new AppError(
        "VALIDATION_ERROR",
        400,
        "Form unggahan foto tidak valid.",
      );
    }
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError(
        "VALIDATION_ERROR",
        400,
        "File foto wajib dipilih.",
      );
    }
    const result = await uploadQcPhoto(id, file, context);
    return created(result, "Foto QC berhasil diunggah.");
  } catch (error) {
    return fail(error);
  }
}
