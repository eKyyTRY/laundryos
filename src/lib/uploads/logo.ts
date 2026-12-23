import { AppError } from "@/lib/errors";

export const LOGO_MAX_BYTES = 1024 * 1024;

const LOGO_MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

export function detectLogoExtension(bytes: Uint8Array): string | null {
  if (
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "png";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "jpg";
  }
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP")) {
    return "webp";
  }
  return null;
}

export function validateLogoUpload(input: {
  type: string;
  size: number;
  bytes: Uint8Array;
}): { extension: string } {
  if (input.size <= 0) {
    throw new AppError("VALIDATION_ERROR", 400, "File logo wajib diisi.");
  }
  if (input.size > LOGO_MAX_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Ukuran logo maksimal 1 MB.",
    );
  }
  const expected = LOGO_MIME_EXTENSIONS[input.type];
  if (!expected) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Format logo harus PNG, JPEG, atau WebP.",
    );
  }
  const detected = detectLogoExtension(input.bytes);
  if (!detected || detected !== expected) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Isi file tidak sesuai dengan format gambar.",
    );
  }
  return { extension: detected };
}
