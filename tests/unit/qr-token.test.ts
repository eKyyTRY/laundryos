import { beforeEach, describe, expect, it } from "vitest";

import {
  buildQrPayload,
  decryptQrToken,
  encryptQrToken,
  generateQrToken,
  hashQrToken,
} from "@/lib/qr/token";

const TEST_KEY = Buffer.alloc(32, 7).toString("base64");

beforeEach(() => {
  process.env.QR_TOKEN_ENCRYPTION_KEY = TEST_KEY;
});

describe("QR token", () => {
  it("menghasilkan token acak base64url minimal 256-bit", () => {
    const first = generateQrToken();
    const second = generateQrToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first).not.toBe(second);
  });

  it("menghasilkan hash SHA-256 hex yang konsisten", () => {
    const token = generateQrToken();
    const hash = hashQrToken(token);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashQrToken(token)).toBe(hash);
    expect(hashQrToken(`${token}x`)).not.toBe(hash);
  });

  it("mengenkripsi dan mendekripsi token dengan AES-256-GCM", () => {
    const token = generateQrToken();
    const ciphertext = encryptQrToken(token);

    expect(ciphertext.startsWith("v1.")).toBe(true);
    expect(ciphertext).not.toContain(token);
    expect(decryptQrToken(ciphertext)).toBe(token);
  });

  it("menghasilkan ciphertext berbeda untuk token yang sama", () => {
    const token = generateQrToken();
    expect(encryptQrToken(token)).not.toBe(encryptQrToken(token));
  });

  it("menolak ciphertext yang dimodifikasi", () => {
    const token = generateQrToken();
    const parts = encryptQrToken(token).split(".");
    const tampered = [parts[0], parts[1], parts[2], `${parts[3]}x`].join(".");

    expect(() => decryptQrToken(tampered)).toThrow();
  });

  it("membentuk payload QR ke halaman scan internal", () => {
    const payload = buildQrPayload("abc_DEF-123", "https://laundry.example/");
    expect(payload).toBe(
      "https://laundry.example/scan/qr?token=abc_DEF-123",
    );
  });

  it("menolak key yang bukan 32 byte", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = "terlalu-pendek";
    expect(() => encryptQrToken(generateQrToken())).toThrow();
  });
});
