import { AppError } from "@/lib/errors";

type SupabaseErrorLike = {
  code?: string | null;
  message?: string | null;
};

const PREFIX_MAP: Record<
  string,
  { code: string; status: number }
> = {
  VALIDATION_ERROR: { code: "VALIDATION_ERROR", status: 400 },
  UNAUTHENTICATED: { code: "UNAUTHENTICATED", status: 401 },
  FORBIDDEN: { code: "FORBIDDEN", status: 403 },
  NOT_FOUND: { code: "NOT_FOUND", status: 404 },
  CONFLICT: { code: "CONFLICT", status: 409 },
  OVERPAYMENT: { code: "OVERPAYMENT", status: 422 },
  INVALID_TRANSITION: { code: "INVALID_TRANSITION", status: 422 },
  QC_NOT_PASSED: { code: "QC_NOT_PASSED", status: 422 },
  NEGATIVE_STOCK: { code: "NEGATIVE_STOCK", status: 422 },
  PAYMENT_NOT_EDITABLE: { code: "PAYMENT_NOT_EDITABLE", status: 422 },
};

export function mapSupabaseError(error: SupabaseErrorLike | null): AppError {
  if (!error) {
    return new AppError("INTERNAL_ERROR", 500, "Terjadi kendala pada server.");
  }

  const message = (error.message ?? "").trim();
  const separatorIndex = message.indexOf(":");
  const prefix = separatorIndex > 0 ? message.slice(0, separatorIndex) : "";
  const detail =
    separatorIndex > 0 ? message.slice(separatorIndex + 1).trim() : message;

  const mapped = PREFIX_MAP[prefix];
  if (mapped) {
    return new AppError(
      mapped.code,
      mapped.status,
      detail || "Permintaan tidak dapat diproses.",
    );
  }

  if (error.code === "42501") {
    return new AppError("FORBIDDEN", 403, "Anda tidak memiliki akses.");
  }
  if (error.code === "P0002") {
    return new AppError("NOT_FOUND", 404, "Data tidak ditemukan.");
  }
  if (error.code === "23505") {
    return new AppError("CONFLICT", 409, "Data sudah ada.");
  }
  if (error.code === "23514") {
    return new AppError(
      "VALIDATION_ERROR",
      422,
      "Data tidak memenuhi aturan bisnis.",
    );
  }
  if (error.code === "22P02") {
    return new AppError("VALIDATION_ERROR", 400, "Format data tidak valid.");
  }

  return new AppError("INTERNAL_ERROR", 500, "Terjadi kendala pada server.");
}
