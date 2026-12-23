import "server-only";

import { isAppError } from "@/lib/errors";

import type { FormActionState } from "./form-state";

export function toFormErrorState(error: unknown): FormActionState {
  if (isAppError(error)) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.fieldErrors,
    };
  }

  return {
    status: "error",
    message: "Terjadi kendala. Coba lagi beberapa saat lagi.",
  };
}
