import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { AppError } from "@/lib/errors";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function assertCronSecret(request: Request): void {
  const expected = process.env.CRON_SECRET ?? "";
  if (!expected) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Kron tidak terautentikasi.",
    );
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !timingSafeEqual(digest(token), digest(expected))) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Kron tidak terautentikasi.",
    );
  }
}
