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
  handleSubmitCareDocument,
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
  adminSupabaseRequest,
  fetchPersonalizedCatalogPayload,
  fetchPetSpotlightForAdmin,
  fetchPublicBannersPayload,
  fetchPublicCareHubPayload,
  fetchPublicCategoriesPayload,
  fetchPublicCompaniesPayload,
  fetchPublicPetSpotlightsPayload,
  fetchPublicProductByIdPayload,
  fetchPublicProductsPayload,
  updatePetSpotlightWithAdminToken,
  type PublicCompanyRow,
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
    "/api/catalog/companies",
    "/api/catalog/care-hub",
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

          if (pathname === "/api/care-documents/submit" && request.method === "POST") {
            const res = await handleSubmitCareDocument(request, env);
            if (res.status === 201) {
              await purgeEdgeCatalogCache(url.origin);
            }
            return res;
          }

          if (pathname === "/api/admin/care-documents" && request.method === "GET") {
            const admin = await requireAdminUser(request, env);
            const docs = await adminSupabaseRequest<unknown[]>(
              env,
              admin.accessToken,
              "care_documents?select=*&order=created_at.desc&limit=200",
            );
            return jsonResponse({ documents: docs });
          }

          if (pathname.startsWith("/api/admin/care-documents/") && request.method === "PUT") {
            const admin = await requireAdminUser(request, env);
            const id = decodeURIComponent(pathname.slice("/api/admin/care-documents/".length)).trim();
            if (!id || id.includes("/")) throw new ApiError(400, "Invalid document id.");
            const body = (await request.json().catch(() => null)) as {
              status?: "pending_review" | "published" | "rejected";
              admin_notes?: string;
            } | null;
            if (!body) throw new ApiError(400, "Invalid JSON payload.");
            const patch: Record<string, unknown> = {};
            if (body.status && ["pending_review", "published", "rejected"].includes(body.status)) {
              patch.status = body.status;
            }
            if (typeof body.admin_notes === "string") {
              patch.admin_notes = body.admin_notes.trim() || null;
            }
            const updated = await adminSupabaseRequest<unknown[]>(
              env,
              admin.accessToken,
              `care_documents?id=eq.${encodeURIComponent(id)}`,
              {
                method: "PATCH",
                headers: { Prefer: "return=representation" },
                body: JSON.stringify(patch),
              },
            );
            await invalidateCatalogCache(env, { includeCareHub: true });
            await purgeEdgeCatalogCache(url.origin);
            return jsonResponse({ document: updated[0] ?? null });
          }

          if (pathname.startsWith("/api/admin/care-documents/") && request.method === "DELETE") {
            const admin = await requireAdminUser(request, env);
            const id = decodeURIComponent(pathname.slice("/api/admin/care-documents/".length)).trim();
            if (!id || id.includes("/")) throw new ApiError(400, "Invalid document id.");
            const existing = await adminSupabaseRequest<Array<{ pdf_key?: string | null }>>(
              env,
              admin.accessToken,
              `care_documents?select=id,pdf_key&id=eq.${encodeURIComponent(id)}&limit=1`,
            );
            const oldKey = existing[0]?.pdf_key?.trim() || null;
            await adminSupabaseRequest<void>(
              env,
              admin.accessToken,
              `care_documents?id=eq.${encodeURIComponent(id)}`,
              { method: "DELETE" },
            );
            await invalidateCatalogCache(env, { includeCareHub: true });
            await purgeEdgeCatalogCache(url.origin);
            if (oldKey && env.MEDIA_BUCKET) {
              await env.MEDIA_BUCKET.delete(oldKey).catch(() => undefined);
            }
            return jsonResponse({ deleted: true, id });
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

        if (pathname === "/api/catalog/companies" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.companies, 600, () =>
              fetchPublicCompaniesPayload(env),
            );
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname === "/api/catalog/personalized" && request.method === "GET") {
          const petTypeRaw = (url.searchParams.get("petType") ?? "").trim().toLowerCase();
          const lifeStageRaw = (url.searchParams.get("lifeStage") ?? "").trim().toLowerCase();
          const concernsRaw = (url.searchParams.get("concerns") ?? "")
            .split(",")
            .map((c) => c.trim().toLowerCase())
            .filter(Boolean)
            .sort();
          const validPetTypes = new Set(["dog", "cat", "bird", "rabbit", "hamster"]);
          const validStages = new Set(["puppy_kitten", "adult", "senior", "all"]);
          const petType = validPetTypes.has(petTypeRaw) ? petTypeRaw : null;
          const lifeStage = validStages.has(lifeStageRaw) ? lifeStageRaw : null;
          const sig = `${petType ?? "all"}:${lifeStage ?? "all"}:${concernsRaw.join(".") || "none"}`;

          const result = await getOrSetCache(
            env,
            CACHE_KEYS.personalized(sig),
            300,
            () => fetchPersonalizedCatalogPayload(env, { petType, lifeStage, concerns: concernsRaw }),
            CACHE_KEYS.personalizedIndex,
          );
          return jsonResponse(result.value, 200, {
            "X-Cache": result.cacheStatus,
            "Cache-Control": "public, max-age=30, s-maxage=120",
          });
        }

        if (pathname === "/api/catalog/care-hub" && request.method === "GET") {
          const petTypeRaw = (url.searchParams.get("petType") ?? "").trim().toLowerCase();
          const validPetTypes = new Set(["dog", "cat", "bird", "rabbit", "hamster"]);
          const petType = validPetTypes.has(petTypeRaw) ? petTypeRaw : null;
          const cacheKey = CACHE_KEYS.careHub(petType ?? "all");

          const result = await getOrSetCache(
            env,
            cacheKey,
            600,
            () => fetchPublicCareHubPayload(env, petType),
            CACHE_KEYS.careHubIndex,
          );
          return jsonResponse(result.value, 200, {
            "X-Cache": result.cacheStatus,
            "Cache-Control": "public, max-age=60, s-maxage=600",
          });
        }

        if (pathname === "/api/admin/companies" && request.method === "POST") {
          const admin = await requireAdminUser(request, env);
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body || typeof body.name !== "string" || !body.name.trim()) {
            throw new ApiError(400, "Company name is required.");
          }
          const name = body.name.trim();
          const slug =
            typeof body.slug === "string" && body.slug.trim()
              ? body.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-")
              : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const payload = {
            name,
            slug,
            logo_url: typeof body.logo_url === "string" && body.logo_url.trim() ? body.logo_url.trim() : null,
            logo_key: typeof body.logo_key === "string" && body.logo_key.trim() ? body.logo_key.trim() : null,
            description:
              typeof body.description === "string" && body.description.trim() ? body.description.trim() : null,
            supported_pet_types: Array.isArray(body.supported_pet_types)
              ? body.supported_pet_types.filter((t): t is string => typeof t === "string")
              : ["dog", "cat"],
            priority_rank: Number.isFinite(Number(body.priority_rank)) ? Math.round(Number(body.priority_rank)) : 100,
            is_featured: Boolean(body.is_featured),
            is_active: body.is_active !== false,
          };
          const created = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            "companies",
            {
              method: "POST",
              headers: { Prefer: "return=representation" },
              body: JSON.stringify(payload),
            },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true });
          await purgeEdgeCatalogCache(url.origin);
          return jsonResponse({ company: created[0] ?? null }, 201);
        }

        if (pathname.startsWith("/api/admin/companies/") && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const id = decodeURIComponent(pathname.slice("/api/admin/companies/".length)).trim();
          if (!id || id.includes("/")) throw new ApiError(400, "Invalid company id.");
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body) throw new ApiError(400, "Invalid JSON payload.");

          const existingRows = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?select=id,logo_key&id=eq.${encodeURIComponent(id)}&limit=1`,
          );
          const oldLogoKey = existingRows[0]?.logo_key?.trim() || null;

          const patch: Record<string, unknown> = {};
          if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
          if (typeof body.slug === "string" && body.slug.trim()) {
            patch.slug = body.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
          }
          if ("logo_url" in body) {
            patch.logo_url = typeof body.logo_url === "string" && body.logo_url.trim() ? body.logo_url.trim() : null;
          }
          if ("logo_key" in body) {
            patch.logo_key =
              patch.logo_url && typeof body.logo_key === "string" && body.logo_key.trim()
                ? body.logo_key.trim()
                : null;
          }
          if ("description" in body) {
            patch.description =
              typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
          }
          if (Array.isArray(body.supported_pet_types)) {
            patch.supported_pet_types = body.supported_pet_types.filter((t): t is string => typeof t === "string");
          }
          if (Number.isFinite(Number(body.priority_rank))) {
            patch.priority_rank = Math.round(Number(body.priority_rank));
          }
          if (typeof body.is_featured === "boolean") patch.is_featured = body.is_featured;
          if (typeof body.is_active === "boolean") patch.is_active = body.is_active;

          const updated = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?id=eq.${encodeURIComponent(id)}`,
            {
              method: "PATCH",
              headers: { Prefer: "return=representation" },
              body: JSON.stringify(patch),
            },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true, includeProducts: true });
          await purgeEdgeCatalogCache(url.origin);

          const nextLogoKey = "logo_key" in patch ? (patch.logo_key as string | null) : oldLogoKey;
          if (oldLogoKey && oldLogoKey !== nextLogoKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldLogoKey).catch(() => undefined);
          }

          return jsonResponse({ company: updated[0] ?? null });
        }

        if (pathname.startsWith("/api/admin/companies/") && request.method === "DELETE") {
          const admin = await requireAdminUser(request, env);
          const id = decodeURIComponent(pathname.slice("/api/admin/companies/".length)).trim();
          if (!id || id.includes("/")) throw new ApiError(400, "Invalid company id.");

          const existingRows = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?select=id,logo_key&id=eq.${encodeURIComponent(id)}&limit=1`,
          );
          const oldLogoKey = existingRows[0]?.logo_key?.trim() || null;

          await adminSupabaseRequest<void>(
            env,
            admin.accessToken,
            `companies?id=eq.${encodeURIComponent(id)}`,
            { method: "DELETE" },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true, includeProducts: true });
          await purgeEdgeCatalogCache(url.origin);

          if (oldLogoKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldLogoKey).catch(() => undefined);
          }

          return jsonResponse({ deleted: true, id });
        }

        if (pathname === "/api/admin/rankings" && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const body = (await request.json().catch(() => null)) as {
            companies?: Array<{ id: string; priority_rank: number; is_featured?: boolean }>;
            products?: Array<{
              id: string;
              priority_rank?: number;
              company_id?: string | null;
              target_pet_types?: string[];
              target_life_stages?: string[];
              health_tags?: string[];
              feeding_kcal_per_100g?: number | null;
              feeding_notes?: string | null;
            }>;
          } | null;
          if (!body) throw new ApiError(400, "Invalid JSON payload.");

          let updatedCompanies = 0;
          let updatedProducts = 0;

          if (Array.isArray(body.companies)) {
            await Promise.all(
              body.companies.map(async (item) => {
                if (!item.id || !Number.isFinite(Number(item.priority_rank))) return;
                const patch: Record<string, unknown> = { priority_rank: Math.round(Number(item.priority_rank)) };
                if (typeof item.is_featured === "boolean") patch.is_featured = item.is_featured;
                await adminSupabaseRequest(
                  env,
                  admin.accessToken,
                  `companies?id=eq.${encodeURIComponent(item.id)}`,
                  { method: "PATCH", body: JSON.stringify(patch) },
                );
                updatedCompanies += 1;
              }),
            );
          }

          if (Array.isArray(body.products)) {
            await Promise.all(
              body.products.map(async (item) => {
                if (!item.id) return;
                const patch: Record<string, unknown> = {};
                if (Number.isFinite(Number(item.priority_rank))) {
                  patch.priority_rank = Math.round(Number(item.priority_rank));
                }
                if ("company_id" in item) patch.company_id = item.company_id || null;
                if (Array.isArray(item.target_pet_types)) patch.target_pet_types = item.target_pet_types;
                if (Array.isArray(item.target_life_stages)) patch.target_life_stages = item.target_life_stages;
                if (Array.isArray(item.health_tags)) patch.health_tags = item.health_tags;
                if ("feeding_kcal_per_100g" in item) {
                  patch.feeding_kcal_per_100g = item.feeding_kcal_per_100g;
                }
                if ("feeding_notes" in item) patch.feeding_notes = item.feeding_notes;
                if (!Object.keys(patch).length) return;
                await adminSupabaseRequest(
                  env,
                  admin.accessToken,
                  `products?id=eq.${encodeURIComponent(item.id)}`,
                  { method: "PATCH", body: JSON.stringify(patch) },
                );
                updatedProducts += 1;
              }),
            );
          }

          await invalidateCatalogCache(env, {
            includeCompanies: true,
            includeProducts: true,
            includePersonalized: true,
          });
          await purgeEdgeCatalogCache(url.origin);
          return jsonResponse({ updatedCompanies, updatedProducts });
        }

        if (pathname === "/api/admin/pet-profiles" && request.method === "GET") {
          const admin = await requireAdminUser(request, env);
          const rows = await adminSupabaseRequest<
            Array<{
              id: string;
              user_id: string;
              pet_name: string;
              pet_type: string;
              breed: string | null;
              age_months: number | null;
              life_stage: string;
              weight_kg: number | null;
              activity_level: string;
              health_concerns: string[];
              is_active_profile: boolean;
              created_at: string;
              updated_at: string;
            }>
          >(
            env,
            admin.accessToken,
            "pet_profiles?select=id,user_id,pet_name,pet_type,breed,age_months,life_stage,weight_kg,activity_level,health_concerns,is_active_profile,created_at,updated_at&order=updated_at.desc&limit=500",
          );

          const byPetType: Record<string, number> = {};
          const breedCounts: Record<string, number> = {};
          const concernCounts: Record<string, number> = {};
          for (const r of rows) {
            byPetType[r.pet_type] = (byPetType[r.pet_type] ?? 0) + 1;
            const b = r.breed?.trim();
            if (b) breedCounts[b] = (breedCounts[b] ?? 0) + 1;
            for (const c of r.health_concerns ?? []) {
              concernCounts[c] = (concernCounts[c] ?? 0) + 1;
            }
          }
          const topBreeds = Object.entries(breedCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([name, count]) => ({ name, count }));
          const topConcerns = Object.entries(concernCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([name, count]) => ({ name, count }));

          return jsonResponse({
            total: rows.length,
            byPetType,
            topBreeds,
            topConcerns,
            profiles: rows,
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
            includeCompanies?: boolean;
            includePersonalized?: boolean;
            includeCareHub?: boolean;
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
