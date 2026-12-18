import { getR2PublicBaseUrl, type Env as BaseEnv } from "../functions/_lib/env";
import { ApiError, handleApiError, jsonResponse, requireAdminUser } from "../functions/_lib/auth";
import {
  handleNotifyBookingWhatsApp,
  handleNotifyOrderWhatsApp,
  handlePaymentsConfig,
  handlePaymentsCreateOrder,
  handlePaymentsRefund,
  handlePaymentsVerifyOrder,
  handlePaymentsWebhook,
  handleRecordAnalyticsEvent,
  handleSendWhatsAppOtp,
  handleStorageStats,
  handleVerifyWhatsAppOtp,
} from "../functions/_lib/handlers";
import {
  ALLOWED_MEDIA_FOLDERS,
  detectImageMimeFromBytes,
  extensionForMime,
  extractR2KeyFromInput,
  MAX_MEDIA_SIZE_BYTES,
} from "../functions/_lib/media";
import { CACHE_KEYS, checkRateLimit, getOrSetCache, invalidateCatalogCache } from "../functions/_lib/redis";
import { withSecurityHeaders } from "../functions/_lib/security";
import {
  fetchPetSpotlightForAdmin,
  fetchPublicBannersPayload,
  fetchPublicCategoriesPayload,
  fetchPublicPetSpotlightsPayload,
  fetchPublicProductByIdPayload,
  fetchPublicProductsPayload,
  updatePetSpotlightWithAdminToken,
} from "../functions/_lib/supabase";

export interface WorkerEnv extends BaseEnv {
  ASSETS: Fetcher;
}

async function serveWithEdgeCache(
  request: Request,
  ctx: ExecutionContext,
  handler: () => Promise<Response>,
): Promise<Response> {
  const edgeCache = (caches as unknown as { default?: Cache }).default;
  if (!edgeCache) {
    return handler();
  }

  const cacheKey = new Request(new URL(request.url).toString(), { method: "GET" });
  const cached = await edgeCache.match(cacheKey);
  if (cached) {
    const res = new Response(cached.body, cached);
    res.headers.set("X-Edge-Cache", "HIT");
    return res;
  }

  const fresh = await handler();
  if (fresh.status === 200) {
    const toStore = fresh.clone();
    toStore.headers.set("X-Edge-Cache", "MISS");
    ctx.waitUntil(edgeCache.put(cacheKey, toStore));
  }
  return fresh;
}

async function purgeEdgeCatalogCache(origin: string, productId?: string): Promise<void> {
  const edgeCache = (caches as unknown as { default?: Cache }).default;
  if (!edgeCache) return;

  const paths = [
    "/api/catalog/products",
    "/api/catalog/categories",
    "/api/catalog/banners",
    "/api/catalog/pet-spotlights",
    ...(productId ? [`/api/catalog/products/${encodeURIComponent(productId)}`] : []),
  ];
  await Promise.all(paths.map((p) => edgeCache.delete(new Request(`${origin}${p}`, { method: "GET" }))));
}

async function handleMediaUpload(request: Request, env: WorkerEnv): Promise<Response> {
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
}

async function handleMediaDelete(request: Request, env: WorkerEnv): Promise<Response> {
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
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    const handleRequest = async (): Promise<Response> => {
      if (pathname.startsWith("/api/")) {
        try {
          if (pathname === "/api/media/upload" && request.method === "POST") {
            return await handleMediaUpload(request, env);
          }

          if (pathname === "/api/media/delete" && request.method === "DELETE") {
            return await handleMediaDelete(request, env);
          }

          if (pathname === "/api/admin/storage-stats" && request.method === "GET") {
            return await handleStorageStats(request, env);
          }

          if (pathname === "/api/auth/send-whatsapp-otp" && request.method === "POST") {
            return await handleSendWhatsAppOtp(request, env);
          }

          if (pathname === "/api/auth/verify-whatsapp-otp" && request.method === "POST") {
            return await handleVerifyWhatsAppOtp(request, env);
          }

          if (pathname === "/api/notify/order-whatsapp" && request.method === "POST") {
            return await handleNotifyOrderWhatsApp(request, env);
          }

          if (pathname === "/api/notify/booking-whatsapp" && request.method === "POST") {
            return await handleNotifyBookingWhatsApp(request, env);
          }

          if (pathname === "/api/payments/config" && request.method === "GET") {
            return handlePaymentsConfig(env);
          }

          if (pathname === "/api/payments/create-order" && request.method === "POST") {
            return await handlePaymentsCreateOrder(request, env);
          }

          if (pathname === "/api/payments/verify-order" && request.method === "POST") {
            return await handlePaymentsVerifyOrder(request, env);
          }

          if (pathname === "/api/payments/webhook" && request.method === "POST") {
            return await handlePaymentsWebhook(request, env);
          }

          if (pathname === "/api/payments/refund" && request.method === "POST") {
            return await handlePaymentsRefund(request, env);
          }

          if (pathname === "/api/analytics/event" && request.method === "POST") {
            return await handleRecordAnalyticsEvent(request, env);
          }

        if (pathname === "/api/catalog/products" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.products, 300, () =>
              fetchPublicProductsPayload(env),
            );
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=300",
            });
          });
        }

        if (pathname.startsWith("/api/catalog/products/") && request.method === "GET") {
          const id = decodeURIComponent(pathname.slice("/api/catalog/products/".length)).trim();
          if (!id || id.includes("/")) {
            throw new ApiError(400, "Invalid product id.");
          }
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.product(id), 300, () =>
              fetchPublicProductByIdPayload(env, id),
            );
            if (!result.value.product) {
              return jsonResponse({ error: "Product not found." }, 404, {
                "X-Cache": result.cacheStatus,
              });
            }
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=300",
            });
          });
        }

        if (pathname === "/api/catalog/categories" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.categories, 900, () =>
              fetchPublicCategoriesPayload(env),
            );
            return jsonResponse({ categories: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=120, s-maxage=900",
            });
          });
        }

        if (pathname === "/api/catalog/banners" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.banners, 600, () =>
              fetchPublicBannersPayload(env),
            );
            return jsonResponse({ banners: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname === "/api/catalog/pet-spotlights" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.petSpotlights, 600, () =>
              fetchPublicPetSpotlightsPayload(env),
            );
            return jsonResponse({ spotlights: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname.startsWith("/api/admin/pet-spotlights/") && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const slotKey = decodeURIComponent(
            pathname.slice("/api/admin/pet-spotlights/".length),
          ).trim();
          if (!slotKey || slotKey.includes("/")) {
            throw new ApiError(400, "Invalid pet spotlight slot key.");
          }

          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body) {
            throw new ApiError(400, "Invalid JSON payload.");
          }

          const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
            const n = Number(val);
            if (!Number.isFinite(n)) return fallback;
            return Math.min(max, Math.max(min, n));
          };

          const existing = await fetchPetSpotlightForAdmin(env, admin.accessToken, slotKey);
          const oldKey = existing?.food_image_key?.trim() || null;

          const nextFoodUrl =
            typeof body.food_image_url === "string" && body.food_image_url.trim()
              ? body.food_image_url.trim()
              : null;
          const nextFoodKey =
            nextFoodUrl && typeof body.food_image_key === "string" && body.food_image_key.trim()
              ? body.food_image_key.trim()
              : null;

          const patch: Record<string, unknown> = {
            food_image_url: nextFoodUrl,
            food_image_key: nextFoodKey,
            product_id:
              typeof body.product_id === "string" && body.product_id.trim()
                ? body.product_id.trim()
                : null,
            custom_link_url:
              typeof body.custom_link_url === "string" && body.custom_link_url.trim()
                ? body.custom_link_url.trim()
                : null,
            badge_label:
              typeof body.badge_label === "string" && body.badge_label.trim()
                ? body.badge_label.trim()
                : null,
            anchor_x: clamp(body.anchor_x, 0, 100, 50),
            anchor_y: clamp(body.anchor_y, 0, 100, 50),
            food_scale: clamp(body.food_scale, 0.6, 1.4, 1.0),
            food_rotation: clamp(body.food_rotation, -35, 35, 0),
            is_active: typeof body.is_active === "boolean" ? body.is_active : true,
          };

          const updated = await updatePetSpotlightWithAdminToken(
            env,
            admin.accessToken,
            slotKey,
            patch,
          );

          await invalidateCatalogCache(env, { includePetSpotlights: true });
          await purgeEdgeCatalogCache(url.origin);

          if (oldKey && oldKey !== nextFoodKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldKey).catch(() => undefined);
          }

          return jsonResponse({ spotlight: updated });
        }

        if (pathname === "/api/catalog/invalidate" && request.method === "POST") {
          await requireAdminUser(request, env);
          const body = (await request.json().catch(() => ({}))) as {
            productId?: string;
            includeProducts?: boolean;
            includeCategories?: boolean;
            includeBanners?: boolean;
            includePetSpotlights?: boolean;
          };
          const invalidated = await invalidateCatalogCache(env, body);
          await purgeEdgeCatalogCache(url.origin, body.productId);
          return jsonResponse({ invalidated });
        }

          return jsonResponse({ error: "Not found." }, 404);
        } catch (error) {
          return handleApiError(error);
        }
      }

      return env.ASSETS.fetch(request);
    };

    return withSecurityHeaders(await handleRequest());
  },
} satisfies ExportedHandler<WorkerEnv>;
