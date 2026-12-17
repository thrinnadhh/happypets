import type { Env } from "../../_lib/env";
import { getR2PublicBaseUrl } from "../../_lib/env";
import { ApiError, handleApiError, jsonResponse, requireAdminUser } from "../../_lib/auth";
import {
  ALLOWED_MEDIA_FOLDERS,
  detectImageMimeFromBytes,
  extensionForMime,
  MAX_MEDIA_SIZE_BYTES,
} from "../../_lib/media";
import { checkRateLimit } from "../../_lib/redis";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const admin = await requireAdminUser(request, env);

    const rate = await checkRateLimit(env, "media-upload", admin.id, 30, 60);
    if (!rate.allowed) {
      throw new ApiError(429, "Too many upload requests. Please try again shortly.", {
        "Retry-After": String(rate.retryAfterSeconds),
      });
    }

    if (!env.MEDIA_BUCKET) {
      throw new ApiError(500, "R2 MEDIA_BUCKET binding is not configured.");
    }

    const contentTypeHeader = request.headers.get("Content-Type") ?? "";
    if (!contentTypeHeader.toLowerCase().includes("multipart/form-data")) {
      throw new ApiError(400, "Expected multipart/form-data request.");
    }

    const formData = await request.formData();
    const rawFolder = String(formData.get("folder") ?? formData.get("entityType") ?? "").trim().toLowerCase();
    if (!ALLOWED_MEDIA_FOLDERS.has(rawFolder)) {
      throw new ApiError(
        400,
        `Invalid folder. Allowed values: ${Array.from(ALLOWED_MEDIA_FOLDERS).join(", ")}.`,
      );
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new ApiError(400, "Missing image file in 'file' field.");
    }

    if (fileEntry.size === 0) {
      throw new ApiError(400, "Uploaded file is empty.");
    }

    if (fileEntry.size > MAX_MEDIA_SIZE_BYTES) {
      throw new ApiError(413, "File exceeds the 5 MB maximum upload size.");
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_MEDIA_SIZE_BYTES) {
      throw new ApiError(413, "File exceeds the 5 MB maximum upload size.");
    }

    const bytes = new Uint8Array(arrayBuffer);
    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime) {
      throw new ApiError(400, "Unsupported image format. Allowed: WebP, JPEG, PNG, AVIF.");
    }

    const now = new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const ext = extensionForMime(detectedMime);
    const key = `${rawFolder}/${yyyy}/${mm}/${crypto.randomUUID()}.${ext}`;

    await env.MEDIA_BUCKET.put(key, bytes, {
      httpMetadata: {
        contentType: detectedMime,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });

    const baseUrl = getR2PublicBaseUrl(env);
    return jsonResponse({
      url: `${baseUrl}/${key}`,
      key,
      contentType: detectedMime,
      size: bytes.byteLength,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
