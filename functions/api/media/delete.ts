import type { Env } from "../../_lib/env";
import { getR2PublicBaseUrl } from "../../_lib/env";
import { ApiError, handleApiError, jsonResponse, requireAdminUser } from "../../_lib/auth";
import { extractR2KeyFromInput } from "../../_lib/media";
import { checkRateLimit } from "../../_lib/redis";

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const admin = await requireAdminUser(request, env);

    const rate = await checkRateLimit(env, "media-delete", admin.id, 30, 60);
    if (!rate.allowed) {
      throw new ApiError(429, "Too many delete requests. Please try again shortly.", {
        "Retry-After": String(rate.retryAfterSeconds),
      });
    }

    if (!env.MEDIA_BUCKET) {
      throw new ApiError(500, "R2 MEDIA_BUCKET binding is not configured.");
    }

    const payload = (await request.json().catch(() => null)) as { key?: string; url?: string } | null;
    if (!payload) {
      throw new ApiError(400, "Expected JSON body with 'key' or 'url'.");
    }

    const r2BaseUrl = getR2PublicBaseUrl(env);
    const key = extractR2KeyFromInput(payload, r2BaseUrl);
    if (!key) {
      throw new ApiError(400, "Invalid R2 key or URL.");
    }

    await env.MEDIA_BUCKET.delete(key);

    return jsonResponse({
      deleted: true,
      key,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
