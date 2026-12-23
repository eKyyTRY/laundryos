import { z } from "zod";

import { AppError } from "@/lib/errors";

export function parseInput<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
): z.infer<T> {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Validasi gagal.",
      parsed.error.flatten().fieldErrors as Record<string, string[]>,
    );
  }

  return parsed.data;
}
