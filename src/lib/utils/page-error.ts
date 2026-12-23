import { notFound } from "next/navigation";

import { isAppError } from "@/lib/errors";

export function handlePageNotFound(error: unknown): never {
  if (isAppError(error) && error.code === "NOT_FOUND") {
    notFound();
  }
  throw error;
}
