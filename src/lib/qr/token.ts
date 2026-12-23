import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TOKEN_VERSION = "v1";

export function generateQrToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashQrToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function getEncryptionKey(): Buffer {
  const raw = process.env.QR_TOKEN_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error("QR_TOKEN_ENCRYPTION_KEY belum diatur di environment.");
  }

  const key = /^[0-9a-fA-F]{64}$/.test(raw)
    ? Buffer.from(raw, "hex")
    : Buffer.from(raw, "base64");

  if (key.length !== 32) {
    throw new Error(
      "QR_TOKEN_ENCRYPTION_KEY harus 32 byte (base64 44 karakter atau hex 64 karakter).",
    );
  }

  return key;
}

export function encryptQrToken(token: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    TOKEN_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptQrToken(payload: string): string {
  const [version, ivPart, tagPart, dataPart] = payload.split(".");
  if (version !== TOKEN_VERSION || !ivPart || !tagPart || !dataPart) {
    throw new Error("Format token QR tidak valid.");
  }

  const key = getEncryptionKey();
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}

export function buildQrPayload(
  token: string,
  appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
): string {
  return `${appUrl.replace(/\/$/, "")}/scan/qr?token=${encodeURIComponent(token)}`;
}
