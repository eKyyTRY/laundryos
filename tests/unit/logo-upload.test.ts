import { describe, expect, it } from "vitest";

import {
  detectLogoExtension,
  LOGO_MAX_BYTES,
  validateLogoUpload,
} from "@/lib/uploads/logo";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("logo upload validation", () => {
  it("mendeteksi ekstensi dari magic bytes", () => {
    expect(detectLogoExtension(PNG_BYTES)).toBe("png");
    expect(detectLogoExtension(JPEG_BYTES)).toBe("jpg");
    expect(detectLogoExtension(WEBP_BYTES)).toBe("webp");
    expect(detectLogoExtension(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });

  it("menerima PNG, JPEG, dan WebP valid", () => {
    expect(
      validateLogoUpload({ type: "image/png", size: PNG_BYTES.length, bytes: PNG_BYTES }),
    ).toEqual({ extension: "png" });
    expect(
      validateLogoUpload({ type: "image/jpeg", size: JPEG_BYTES.length, bytes: JPEG_BYTES }),
    ).toEqual({ extension: "jpg" });
    expect(
      validateLogoUpload({ type: "image/webp", size: WEBP_BYTES.length, bytes: WEBP_BYTES }),
    ).toEqual({ extension: "webp" });
  });

  it("menolak SVG dan MIME di luar whitelist", () => {
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    expect(() =>
      validateLogoUpload({ type: "image/svg+xml", size: svg.length, bytes: svg }),
    ).toThrow(/Format logo/);
    expect(() =>
      validateLogoUpload({ type: "application/pdf", size: 10, bytes: PNG_BYTES }),
    ).toThrow(/Format logo/);
  });

  it("menolak MIME palsu yang tidak cocok dengan magic bytes", () => {
    expect(() =>
      validateLogoUpload({
        type: "image/png",
        size: JPEG_BYTES.length,
        bytes: JPEG_BYTES,
      }),
    ).toThrow(/tidak sesuai/);
    const svg = new TextEncoder().encode("<svg></svg>");
    expect(() =>
      validateLogoUpload({ type: "image/png", size: svg.length, bytes: svg }),
    ).toThrow(/tidak sesuai/);
  });

  it("menolak file kosong dan melebihi 1 MB", () => {
    expect(() =>
      validateLogoUpload({ type: "image/png", size: 0, bytes: PNG_BYTES }),
    ).toThrow(/wajib diisi/);
    expect(() =>
      validateLogoUpload({
        type: "image/png",
        size: LOGO_MAX_BYTES + 1,
        bytes: PNG_BYTES,
      }),
    ).toThrow(/maksimal 1 MB/);
  });
});
