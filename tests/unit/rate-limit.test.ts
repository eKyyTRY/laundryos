import { afterEach, describe, expect, it, vi } from "vitest";

import { isAppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";

afterEach(() => {
  vi.useRealTimers();
});

describe("enforceRateLimit", () => {
  it("mengizinkan sampai batas lalu menolak dengan RATE_LIMITED", () => {
    const key = `test-limit-${Math.random()}`;
    enforceRateLimit(key, { limit: 2, windowMs: 60_000 });
    enforceRateLimit(key, { limit: 2, windowMs: 60_000 });
    try {
      enforceRateLimit(key, { limit: 2, windowMs: 60_000 });
      expect.unreachable("seharusnya melempar RATE_LIMITED");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe("RATE_LIMITED");
        expect(error.httpStatus).toBe(429);
      }
    }
  });

  it("mereset hitungan setelah jendela waktu berakhir", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T10:00:00Z"));
    const key = `test-window-${Math.random()}`;
    enforceRateLimit(key, { limit: 1, windowMs: 1_000 });
    expect(() =>
      enforceRateLimit(key, { limit: 1, windowMs: 1_000 }),
    ).toThrow(/Terlalu banyak permintaan/);
    vi.advanceTimersByTime(1_001);
    expect(() =>
      enforceRateLimit(key, { limit: 1, windowMs: 1_000 }),
    ).not.toThrow();
  });

  it("memisahkan bucket per key", () => {
    const a = `test-a-${Math.random()}`;
    const b = `test-b-${Math.random()}`;
    enforceRateLimit(a, { limit: 1, windowMs: 60_000 });
    expect(() =>
      enforceRateLimit(a, { limit: 1, windowMs: 60_000 }),
    ).toThrow();
    expect(() =>
      enforceRateLimit(b, { limit: 1, windowMs: 60_000 }),
    ).not.toThrow();
  });
});
