export const ALLOWED_MEDIA_FOLDERS = new Set([
  "products",
  "categories",
  "banners",
  "services",
  "pets",
  "mascots",
  "companies",
  "documents",
]);

export const MAX_MEDIA_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  // '%PDF-' = 0x25 0x50 0x44 0x46 0x2D
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export type AllowedImageMime = "image/webp" | "image/jpeg" | "image/png" | "image/avif";

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
};

export function extensionForMime(mime: AllowedImageMime): string {
  return MIME_TO_EXT[mime];
}

/**
 * Inspects file magic bytes so spoofed extensions or Content-Type headers are rejected.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // AVIF: ISO BMFF 'ftypavif' or 'ftypavis' at bytes 4..11
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    bytes[8] === 0x61 &&
    bytes[9] === 0x76 &&
    bytes[10] === 0x69 &&
    (bytes[11] === 0x66 || bytes[11] === 0x73)
  ) {
    return "image/avif";
  }

  return null;
}

export function validateR2ObjectKey(rawKey: string): string | null {
  const key = rawKey.trim();
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\") || /[\0\r\n]/.test(key)) {
    return null;
  }

  const folder = key.split("/")[0];
  if (!ALLOWED_MEDIA_FOLDERS.has(folder)) {
    return null;
  }

  if (!/^[a-z]+\/\d{4}\/\d{2}\/[a-zA-Z0-9._-]+$/.test(key)) {
    return null;
  }

  return key;
}

export function extractR2KeyFromInput(
  input: { key?: string; url?: string },
  r2PublicBaseUrl: string,
): string | null {
  if (typeof input.key === "string" && input.key.trim()) {
    return validateR2ObjectKey(input.key);
  }

  if (typeof input.url === "string" && input.url.trim()) {
    const normalizedBase = r2PublicBaseUrl.replace(/\/+$/, "");
    const rawUrl = input.url.trim();
    if (!rawUrl.startsWith(`${normalizedBase}/`)) {
      return null;
    }
    const extractedKey = rawUrl.slice(normalizedBase.length + 1).split("?")[0];
    return validateR2ObjectKey(extractedKey);
  }

  return null;
}
