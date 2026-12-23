import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import {
  removeBusinessLogo,
  uploadBusinessLogo,
} from "@/services/settings.service";

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("settings.manage");
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new AppError(
        "VALIDATION_ERROR",
        400,
        "Form unggahan logo tidak valid.",
      );
    }
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", 400, "File logo wajib dipilih.");
    }
    const result = await uploadBusinessLogo(file, context);
    return created(result, "Logo bisnis berhasil diunggah.");
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE() {
  try {
    const context = await getApiAuth("settings.manage");
    const result = await removeBusinessLogo(context);
    return ok(result, "Logo bisnis berhasil dihapus.");
  } catch (error) {
    return fail(error);
  }
}
