import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { isAppError } from "@/lib/errors";

export function ok<T>(
  data: T,
  message = "Permintaan berhasil.",
  meta: unknown = null,
  status = 200,
) {
  return NextResponse.json(
    { success: true, message, data, meta },
    { status },
  );
}

export function created<T>(data: T, message = "Data berhasil dibuat.") {
  return ok(data, message, null, 201);
}

export function fail(error: unknown) {
  if (isAppError(error)) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
        errors: error.fieldErrors ?? {},
      },
      { status: error.httpStatus },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        message: "Validasi gagal.",
        errors: error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      success: false,
      message: "Terjadi kendala pada server.",
      errors: {},
    },
    { status: 500 },
  );
}
