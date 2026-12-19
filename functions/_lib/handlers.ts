import { ApiError, jsonResponse, requireAdminUser, requireAuthenticatedUser } from "./auth";
import { claimWebhookEvent, computeCashfreeSignature, getCashfreeConfig } from "./cashfree";
import { getR2PublicBaseUrl, getSupabaseAnonKey, getSupabaseUrl, type Env } from "./env";
import { isPdfMagicBytes, MAX_PDF_SIZE_BYTES } from "./media";
import { checkRateLimit, invalidateCatalogCache } from "./redis";
import { timingSafeEqual } from "./security";
import {
  generateSixDigitOtp,
  hashOtp,
  isWhatsAppConfigured,
  normalizeWhatsAppPhone,
  notifyAdminsWhatsApp,
  sendWhatsAppTemplate,
} from "./whatsapp";

const R2_FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024;
const SUPABASE_STORAGE_FREE_BYTES = 1 * 1024 * 1024 * 1024;
const SUPABASE_DB_FREE_BYTES = 500 * 1024 * 1024;

function requireServiceKey(env: Env): string {
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) {
    throw new ApiError(503, "SUPABASE_SERVICE_ROLE_KEY is not configured on the Worker.");
  }
  return key;
}

async function fetchTableRowCount(
  supabaseUrl: string,
  authKey: string,
  table: string,
): Promise<number | null> {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?select=id&limit=1`, {
      method: "GET",
      headers: {
        apikey: authKey,
        Authorization: `Bearer ${authKey}`,
        Prefer: "count=exact",
      },
    });
    const range = res.headers.get("Content-Range") ?? "";
    const totalPart = range.split("/")[1];
    const parsed = totalPart ? Number(totalPart) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function handleStorageStats(request: Request, env: Env): Promise<Response> {
  const admin = await requireAdminUser(request, env);

  let usedBytes = 0;
  let fileCount = 0;
  let cursor: string | undefined;
  let pages = 0;

  if (env.MEDIA_BUCKET && typeof env.MEDIA_BUCKET.list === "function") {
    do {
      const listed = await env.MEDIA_BUCKET.list({ limit: 1000, ...(cursor ? { cursor } : {}) });
      for (const obj of listed.objects ?? []) {
        usedBytes += Number(obj.size) || 0;
        fileCount += 1;
      }
      cursor = listed.truncated ? listed.cursor : undefined;
      pages += 1;
    } while (cursor && pages < 20);
  }

  const supabaseUrl = getSupabaseUrl(env);
  const authKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || admin.accessToken || getSupabaseAnonKey(env);
  const tables = ["products", "orders", "pos_bills", "grooming_bookings", "product_requests", "homepage_pet_spotlights"];
  const countsEntries = await Promise.all(
    tables.map(async (table) => [table, await fetchTableRowCount(supabaseUrl, authKey, table)] as const),
  );
  const tablesObj = Object.fromEntries(countsEntries);
  const totalRows = countsEntries.reduce((sum, [, count]) => sum + (count ?? 0), 0);

  let sbStorageUsedBytes = 0;
  let sbStorageFileCount = 0;
  if (env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    try {
      const sbHeaders = {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY.trim(),
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY.trim()}`,
      };
      const bucketsRes = await fetch(`${supabaseUrl}/storage/v1/bucket`, { headers: sbHeaders });
      if (bucketsRes.ok) {
        const buckets = (await bucketsRes.json().catch(() => [])) as Array<{ id?: string }>;
        for (const b of buckets) {
          if (!b?.id) continue;
          const listRes = await fetch(
            `${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(b.id)}`,
            {
              method: "POST",
              headers: { ...sbHeaders, "Content-Type": "application/json" },
              body: JSON.stringify({ prefix: "", limit: 1000, offset: 0 }),
            },
          ).catch(() => null);
          if (listRes?.ok) {
            const items = (await listRes.json().catch(() => [])) as Array<{ metadata?: { size?: number } }>;
            for (const item of items) {
              const sz = Number(item?.metadata?.size);
              if (Number.isFinite(sz) && sz > 0) {
                sbStorageUsedBytes += sz;
                sbStorageFileCount += 1;
              }
            }
          }
        }
      }
    } catch {
      // Ignore storage bucket listing error
    }
  }

  return jsonResponse({
    r2: {
      configured: Boolean(env.MEDIA_BUCKET),
      usedBytes,
      fileCount,
      limitBytes: R2_FREE_TIER_BYTES,
      availableBytes: Math.max(0, R2_FREE_TIER_BYTES - usedBytes),
      usagePercent: Number(((usedBytes / R2_FREE_TIER_BYTES) * 100).toFixed(2)),
    },
    supabase: {
      configured: true,
      storageUsedBytes: sbStorageUsedBytes,
      storageFileCount: sbStorageFileCount,
      storageLimitBytes: SUPABASE_STORAGE_FREE_BYTES,
      storageAvailableBytes: Math.max(0, SUPABASE_STORAGE_FREE_BYTES - sbStorageUsedBytes),
      dbLimitBytes: SUPABASE_DB_FREE_BYTES,
      totalRows,
    },
    tables: tablesObj,
  });
}

export async function handleSendWhatsAppOtp(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { phone?: string } | null;
  const rawPhone = body?.phone?.trim() ?? "";
  if (!rawPhone) {
    throw new ApiError(400, "WhatsApp mobile number is required.");
  }

  let phoneDigits: string;
  try {
    phoneDigits = normalizeWhatsAppPhone(rawPhone);
  } catch (err) {
    throw new ApiError(400, err instanceof Error ? err.message : "Invalid phone number.");
  }

  const rate = await checkRateLimit(env, "whatsapp-otp", phoneDigits, 5, 60);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many OTP requests. Please wait a minute.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const secret = env.OTP_HMAC_SECRET?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret || !env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return jsonResponse({
      sent: false,
      configured: false,
      message: "WhatsApp OTP backend secrets are not configured yet.",
    }, 503);
  }

  const otp = generateSixDigitOtp();
  const otpHash = await hashOtp(phoneDigits, otp, secret);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const supabaseUrl = getSupabaseUrl(env);
  const serviceKey = requireServiceKey(env);
  const insertRes = await fetch(`${supabaseUrl}/rest/v1/whatsapp_otp_challenges`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone_digits: phoneDigits,
      otp_hash: otpHash,
      expires_at: expiresAt,
    }),
  });

  if (!insertRes.ok) {
    throw new ApiError(500, "Failed to create OTP challenge.");
  }

  const templateName = env.WHATSAPP_OTP_TEMPLATE?.trim() || "happypets_auth_otp";
  const delivery = isWhatsAppConfigured(env)
    ? await sendWhatsAppTemplate(env, { to: phoneDigits, templateName, bodyParams: [otp] })
    : { sent: false, reason: "WhatsApp Cloud API token not configured." };

  if (!delivery.sent) {
    throw new ApiError(502, delivery.reason || "Unable to deliver WhatsApp OTP.");
  }

  return jsonResponse({ sent: true, configured: true, expiresInSeconds: 300 });
}

export async function handleVerifyWhatsAppOtp(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { phone?: string; otp?: string } | null;
  const rawPhone = body?.phone?.trim() ?? "";
  const otp = body?.otp?.trim() ?? "";
  if (!rawPhone || !/^\d{4,8}$/.test(otp)) {
    throw new ApiError(400, "Valid phone number and OTP code are required.");
  }

  const phoneDigits = normalizeWhatsAppPhone(rawPhone);
  const secret = env.OTP_HMAC_SECRET?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const serviceKey = requireServiceKey(env);
  if (!secret) {
    throw new ApiError(503, "OTP verification secret is not configured.");
  }

  const supabaseUrl = getSupabaseUrl(env);
  const res = await fetch(
    `${supabaseUrl}/rest/v1/whatsapp_otp_challenges?phone_digits=eq.${encodeURIComponent(phoneDigits)}&consumed=eq.false&order=created_at.desc&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    },
  );
  const rows = (await res.json().catch(() => [])) as Array<{
    id: string;
    otp_hash: string;
    expires_at: string;
    attempts: number;
  }>;

  const challenge = rows[0];
  if (!challenge) {
    throw new ApiError(400, "No active OTP found. Please request a new code.");
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    throw new ApiError(400, "OTP expired. Please request a new code.");
  }
  if (challenge.attempts >= 5) {
    throw new ApiError(429, "Too many failed attempts. Request a new OTP.");
  }

  const candidateHash = await hashOtp(phoneDigits, otp, secret);
  if (!timingSafeEqual(candidateHash, challenge.otp_hash)) {
    const incRes = await fetch(`${supabaseUrl}/rest/v1/rpc/increment_whatsapp_otp_attempt`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_challenge_id: challenge.id,
        p_max_attempts: 5,
      }),
    });
    const newAttempts = incRes.ok ? await incRes.json().catch(() => null) : null;
    if (newAttempts === null) {
      throw new ApiError(429, "Too many failed attempts. Request a new OTP.");
    }
    throw new ApiError(400, "Incorrect OTP code.");
  }

  await fetch(`${supabaseUrl}/rest/v1/whatsapp_otp_challenges?id=eq.${challenge.id}`, {
    method: "PATCH",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ consumed: true }),
  });

  const proofExp = Math.floor(Date.now() / 1000) + 900; // 15 minutes
  const proofSig = await hashOtp(phoneDigits, `care_doc_upload:${proofExp}`, secret);
  const uploadProofToken = `${phoneDigits}.${proofExp}.${proofSig}`;

  return jsonResponse({
    verified: true,
    phone: phoneDigits,
    uploadProofToken,
    expiresInSeconds: 900,
  });
}

const CARE_DOC_CONSENT_VERSION = "v1.0";
const CARE_DOC_CONSENT_STATEMENT =
  "I accept the Privacy Policy and confirm this PDF/guide is my own original content or I have permission to share it. I take full responsibility for its accuracy and legality.";

async function verifyCareDocProofToken(
  token: string,
  phoneDigits: string,
  secret: string,
): Promise<boolean> {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return false;
  const [tokenPhone, expStr, sig] = parts;
  if (!tokenPhone || tokenPhone !== phoneDigits) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await hashOtp(phoneDigits, `care_doc_upload:${exp}`, secret);
  return timingSafeEqual(sig, expected);
}

export async function handleSubmitCareDocument(request: Request, env: Env): Promise<Response> {
  const secret = env.OTP_HMAC_SECRET?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const serviceKey = requireServiceKey(env);
  if (!secret) {
    throw new ApiError(503, "OTP verification secret is not configured.");
  }

  const contentType = (request.headers.get("Content-Type") ?? "").toLowerCase();
  let title = "";
  let docType: "pdf" | "written" = "written";
  let category = "general";
  let petTypes: string[] = ["dog"];
  let summary = "";
  let bodyContent = "";
  let authorName = "";
  let rawPhone = "";
  let uploadProofToken = "";
  let acceptedPrivacyPolicy = false;
  let acceptedResponsibility = false;
  let pdfFile: File | null = null;

  const parseBool = (val: unknown): boolean =>
    val === true || val === "true" || val === "1" || val === "on";

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    title = String(form.get("title") ?? "").trim();
    docType = String(form.get("doc_type") ?? "pdf").trim() === "pdf" ? "pdf" : "written";
    category = String(form.get("category") ?? "general").trim();
    try {
      const parsedPets = JSON.parse(String(form.get("pet_types") ?? '["dog"]'));
      if (Array.isArray(parsedPets) && parsedPets.length) {
        petTypes = parsedPets.filter((p): p is string => typeof p === "string");
      }
    } catch {
      petTypes = String(form.get("pet_types") ?? "dog")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    summary = String(form.get("summary") ?? "").trim();
    bodyContent = String(form.get("body_content") ?? "").trim();
    authorName = String(form.get("author_name") ?? "").trim();
    rawPhone = String(form.get("whatsapp_phone") ?? "").trim();
    uploadProofToken = String(form.get("upload_proof_token") ?? "").trim();
    acceptedPrivacyPolicy = parseBool(form.get("accepted_privacy_policy"));
    acceptedResponsibility = parseBool(form.get("accepted_responsibility"));
    const fileEntry = form.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) pdfFile = fileEntry;
  } else {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new ApiError(400, "Invalid request payload.");
    title = String(body.title ?? "").trim();
    docType = body.doc_type === "pdf" ? "pdf" : "written";
    category = String(body.category ?? "general").trim();
    if (Array.isArray(body.pet_types) && body.pet_types.length) {
      petTypes = body.pet_types.filter((p): p is string => typeof p === "string");
    }
    summary = String(body.summary ?? "").trim();
    bodyContent = String(body.body_content ?? "").trim();
    authorName = String(body.author_name ?? "").trim();
    rawPhone = String(body.whatsapp_phone ?? "").trim();
    uploadProofToken = String(body.upload_proof_token ?? "").trim();
    acceptedPrivacyPolicy = parseBool(body.accepted_privacy_policy);
    acceptedResponsibility = parseBool(body.accepted_responsibility);
  }

  if (!acceptedPrivacyPolicy || !acceptedResponsibility) {
    throw new ApiError(
      400,
      "You must accept the Privacy Policy and confirm responsibility for this content before uploading.",
    );
  }

  let phoneDigits: string;
  try {
    phoneDigits = normalizeWhatsAppPhone(rawPhone);
  } catch (err) {
    throw new ApiError(400, err instanceof Error ? err.message : "Valid WhatsApp number is required.");
  }

  const validProof = await verifyCareDocProofToken(uploadProofToken, phoneDigits, secret);
  if (!validProof) {
    throw new ApiError(
      403,
      "WhatsApp OTP verification is required (or expired). Please verify a fresh OTP code before submitting.",
    );
  }

  const rate = await checkRateLimit(env, "care-doc-submit", phoneDigits, 10, 300);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many submissions. Please wait a few minutes.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  if (!title || title.length < 3) {
    throw new ApiError(400, "Please enter a clear title (at least 3 characters).");
  }
  if (!authorName || authorName.length < 2) {
    throw new ApiError(400, "Please enter your name or clinic name.");
  }

  const allowedCategories = new Set([
    "feeding",
    "fever",
    "ticks_fleas",
    "digestive",
    "skin_coat",
    "ears_eyes",
    "dehydration",
    "general",
  ]);
  const safeCategory = allowedCategories.has(category) ? category : "general";

  const allowedPets = new Set(["dog", "cat", "bird", "rabbit", "hamster"]);
  const safePetTypes = petTypes.map((p) => p.toLowerCase()).filter((p) => allowedPets.has(p));
  if (!safePetTypes.length) safePetTypes.push("dog");

  // Optionally detect if caller is an approved admin (auto-publish) or regular user (pending_review)
  let submitterUserId: string | null = null;
  let initialStatus: "pending_review" | "published" = "pending_review";
  if (request.headers.get("Authorization")?.startsWith("Bearer ")) {
    try {
      const admin = await requireAdminUser(request, env);
      submitterUserId = admin.id;
      initialStatus = "published";
    } catch {
      submitterUserId = null;
      initialStatus = "pending_review";
    }
  }

  let pdfUrl: string | null = null;
  let pdfKey: string | null = null;
  let pdfSizeBytes: number | null = null;

  if (docType === "pdf") {
    if (!pdfFile) {
      throw new ApiError(400, "Please attach a PDF file.");
    }
    if (pdfFile.size > MAX_PDF_SIZE_BYTES) {
      throw new ApiError(413, "PDF exceeds the 10 MB maximum upload size.");
    }
    const arrayBuffer = await pdfFile.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_PDF_SIZE_BYTES) {
      throw new ApiError(413, "PDF exceeds the 10 MB maximum upload size.");
    }
    const bytes = new Uint8Array(arrayBuffer);
    if (!isPdfMagicBytes(bytes)) {
      throw new ApiError(400, "Invalid file format. Only real PDF documents (.pdf) are allowed.");
    }
    if (!env.MEDIA_BUCKET) {
      throw new ApiError(500, "R2 MEDIA_BUCKET binding is not configured.");
    }

    const now = new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    pdfKey = `documents/${yyyy}/${mm}/${crypto.randomUUID()}.pdf`;
    await env.MEDIA_BUCKET.put(pdfKey, bytes, {
      httpMetadata: {
        contentType: "application/pdf",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    pdfUrl = `${getR2PublicBaseUrl(env)}/${pdfKey}`;
    pdfSizeBytes = bytes.byteLength;
  } else {
    if (bodyContent.length < 20) {
      throw new ApiError(400, "Please write at least 20 characters for your guide.");
    }
  }

  const supabaseUrl = getSupabaseUrl(env);
  const insertRes = await fetch(`${supabaseUrl}/rest/v1/care_documents`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      title,
      doc_type: docType,
      category: safeCategory,
      pet_types: safePetTypes,
      summary: summary || null,
      body_content: docType === "written" ? bodyContent : bodyContent || null,
      pdf_url: pdfUrl,
      pdf_key: pdfKey,
      pdf_size_bytes: pdfSizeBytes,
      author_name: authorName,
      user_id: submitterUserId,
      verified_whatsapp_phone: phoneDigits,
      otp_verified_at: new Date().toISOString(),
      accepted_privacy_policy: true,
      accepted_responsibility: true,
      consent_version: CARE_DOC_CONSENT_VERSION,
      consent_statement: CARE_DOC_CONSENT_STATEMENT,
      status: initialStatus,
    }),
  });

  if (!insertRes.ok) {
    if (pdfKey && env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.delete(pdfKey).catch(() => undefined);
    }
    const errText = await insertRes.text().catch(() => "");
    throw new ApiError(500, `Failed to save care document: ${errText || insertRes.statusText}`);
  }

  const createdRows = (await insertRes.json()) as Array<{
    id: string;
    title: string;
    doc_type: string;
    pdf_url: string | null;
    status: string;
    created_at: string;
  }>;

  if (initialStatus === "published") {
    await invalidateCatalogCache(env, { includeCareHub: true });
  }

  return jsonResponse({ document: createdRows[0] ?? null }, 201);
}

export async function handleNotifyOrderWhatsApp(request: Request, env: Env): Promise<Response> {
  const user = await requireAuthenticatedUser(request, env);
  const rate = await checkRateLimit(env, "notify-order-whatsapp", user.id, 10, 300);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many WhatsApp notifications. Please wait a few minutes.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const body = (await request.json().catch(() => null)) as {
    phone?: string;
    orderNumber?: string;
    totalInr?: number | string;
    customerName?: string;
  } | null;

  if (!isWhatsAppConfigured(env)) {
    return jsonResponse({ sent: false, configured: false });
  }

  const orderNo = String(body?.orderNumber ?? "").trim() || "Order";
  const total = String(body?.totalInr ?? "").trim() || "0";
  const customer = String(body?.customerName ?? "").trim() || "Customer";
  const customerTemplate = env.WHATSAPP_ORDER_TEMPLATE?.trim() || "happypets_order_confirmation";

  let customerSent = false;
  if (body?.phone?.trim()) {
    const res = await sendWhatsAppTemplate(env, {
      to: body.phone,
      templateName: customerTemplate,
      bodyParams: [customer, orderNo, total],
    });
    customerSent = res.sent;
  }

  const adminSent = await notifyAdminsWhatsApp(
    env,
    env.WHATSAPP_ADMIN_ORDER_TEMPLATE?.trim() || customerTemplate,
    [customer, orderNo, total],
  );

  return jsonResponse({ configured: true, customerSent, adminSent });
}

export async function handleNotifyBookingWhatsApp(request: Request, env: Env): Promise<Response> {
  const user = await requireAuthenticatedUser(request, env);
  const rate = await checkRateLimit(env, "notify-booking-whatsapp", user.id, 10, 300);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many booking notifications. Please wait a few minutes.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const body = (await request.json().catch(() => null)) as {
    phone?: string;
    petName?: string;
    serviceName?: string;
    preferredDate?: string;
    preferredSlot?: string;
  } | null;

  if (!isWhatsAppConfigured(env)) {
    return jsonResponse({ sent: false, configured: false });
  }

  const pet = String(body?.petName ?? "").trim() || "Pet";
  const service = String(body?.serviceName ?? "").trim() || "Grooming";
  const slot = `${String(body?.preferredDate ?? "").trim()} ${String(body?.preferredSlot ?? "").trim()}`.trim();
  const template = env.WHATSAPP_BOOKING_TEMPLATE?.trim() || "happypets_booking_confirmation";

  let customerSent = false;
  if (body?.phone?.trim()) {
    const res = await sendWhatsAppTemplate(env, {
      to: body.phone,
      templateName: template,
      bodyParams: [pet, service, slot],
    });
    customerSent = res.sent;
  }

  const adminSent = await notifyAdminsWhatsApp(
    env,
    env.WHATSAPP_ADMIN_BOOKING_TEMPLATE?.trim() || template,
    [pet, service, slot],
  );

  return jsonResponse({ configured: true, customerSent, adminSent });
}

export function handlePaymentsConfig(env: Env): Response {
  const cfg = getCashfreeConfig(env);
  return jsonResponse({
    configured: cfg.configured,
    envName: cfg.envName,
    sdkUrl: "https://sdk.cashfree.com/js/v3/cashfree.js",
  });
}

export async function handlePaymentsCreateOrder(request: Request, env: Env): Promise<Response> {
  const cfg = getCashfreeConfig(env);
  if (!cfg.configured) {
    throw new ApiError(503, "Cashfree payment gateway credentials are not configured yet.");
  }

  const body = (await request.json().catch(() => null)) as {
    order_id?: string;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    return_url?: string;
    items?: Array<{ productId?: string; quantity?: number }>;
    delivery_quote_id?: string;
    coupon_code?: string;
  } | null;

  const orderId = body?.order_id?.trim() ?? "";
  const customerName = body?.customer_name?.trim() ?? "";
  const cleanPhone = (body?.customer_phone ?? "").replace(/\D/g, "").slice(-10);
  const items = Array.isArray(body?.items) ? body.items : [];

  if (orderId.length < 3 || !customerName || cleanPhone.length < 10 || !items.length) {
    throw new ApiError(400, "Valid order_id, customer_name, 10-digit customer_phone, and items are required.");
  }

  // Recompute authoritative total from Supabase products (never trust client-supplied prices)
  const supabaseUrl = getSupabaseUrl(env);
  const authKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || getSupabaseAnonKey(env);
  const ids = items.map((i) => i.productId).filter((id): id is string => Boolean(id));
  const prodRes = await fetch(
    `${supabaseUrl}/rest/v1/products?select=id,price_inr,discount&id=in.(${ids.map((id) => encodeURIComponent(id)).join(",")})`,
    {
      headers: {
        apikey: authKey,
        Authorization: `Bearer ${authKey}`,
      },
    },
  );
  if (!prodRes.ok) {
    throw new ApiError(502, "Unable to verify product pricing from Supabase.");
  }
  const prodRows = (await prodRes.json()) as Array<{ id: string; price_inr: number; discount?: number | null }>;
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  let subtotal = 0;
  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity ?? 1)));
    const prod = item.productId ? prodMap.get(item.productId) : undefined;
    if (!prod) {
      throw new ApiError(400, `Product ${item.productId ?? ""} not found.`);
    }
    const disc = Math.min(Math.max(Number(prod.discount ?? 0), 0), 95);
    const unit = Number((Number(prod.price_inr) * (1 - disc / 100)).toFixed(2));
    subtotal += unit * qty;
  }

  // Never trust client-supplied discount_inr or shipping_inr.
  // Compute authoritative shipping from delivery_quotes and discount from coupons when supplied.
  let shippingInr = 0;
  const quoteId = body?.delivery_quote_id?.trim() ?? "";
  if (quoteId) {
    const qRes = await fetch(
      `${supabaseUrl}/rest/v1/delivery_quotes?select=delivery_fee_inr,expires_at&id=eq.${encodeURIComponent(quoteId)}&limit=1`,
      { headers: { apikey: authKey, Authorization: `Bearer ${authKey}` } },
    );
    if (qRes.ok) {
      const qRows = (await qRes.json().catch(() => [])) as Array<{
        delivery_fee_inr?: number;
        expires_at?: string;
      }>;
      const q = qRows[0];
      if (!q || (q.expires_at && new Date(q.expires_at).getTime() < Date.now())) {
        throw new ApiError(400, "Delivery quote is invalid or expired.");
      }
      shippingInr = Math.max(0, Number(q.delivery_fee_inr ?? 0));
    } else {
      throw new ApiError(400, "Unable to verify delivery quote.");
    }
  }

  let discountInr = 0;
  const couponCode = body?.coupon_code?.trim().toUpperCase() ?? "";
  if (couponCode) {
    const cRes = await fetch(
      `${supabaseUrl}/rest/v1/coupons?select=discount_type,discount_value,min_order_amount,max_discount_amount,is_active,expires_at&code=eq.${encodeURIComponent(couponCode)}&limit=1`,
      { headers: { apikey: authKey, Authorization: `Bearer ${authKey}` } },
    );
    if (cRes.ok) {
      const cRows = (await cRes.json().catch(() => [])) as Array<{
        discount_type?: string;
        discount_value?: number;
        min_order_amount?: number | null;
        max_discount_amount?: number | null;
        is_active?: boolean;
        expires_at?: string | null;
      }>;
      const coupon = cRows[0];
      if (
        !coupon ||
        coupon.is_active === false ||
        (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now())
      ) {
        throw new ApiError(400, "Coupon code is invalid or expired.");
      }
      const minOrder = Number(coupon.min_order_amount ?? 0);
      if (subtotal < minOrder) {
        throw new ApiError(400, `Coupon requires a minimum order of ₹${minOrder}.`);
      }
      if (coupon.discount_type === "percentage") {
        discountInr = (subtotal * Math.min(Math.max(Number(coupon.discount_value ?? 0), 0), 90)) / 100;
        const maxDisc = Number(coupon.max_discount_amount ?? 0);
        if (maxDisc > 0) discountInr = Math.min(discountInr, maxDisc);
      } else {
        discountInr = Math.max(0, Number(coupon.discount_value ?? 0));
      }
      discountInr = Math.min(discountInr, subtotal);
    } else {
      throw new ApiError(400, "Unable to verify coupon code.");
    }
  }

  const orderAmount = Math.max(1, Number((subtotal + shippingInr - discountInr).toFixed(2)));

  const cfRes = await fetch(`${cfg.baseUrl}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-version": cfg.apiVersion,
      "x-client-id": cfg.appId,
      "x-client-secret": cfg.secretKey,
    },
    body: JSON.stringify({
      order_id: orderId,
      order_amount: orderAmount,
      order_currency: "INR",
      customer_details: {
        customer_id: `cust_${cleanPhone}`,
        customer_name: customerName,
        customer_phone: cleanPhone,
        customer_email: body?.customer_email?.trim() || "orders@thehappypets.in",
      },
      order_meta: {
        return_url: body?.return_url?.trim() || `${new URL(request.url).origin}/customer/orders?order_id={order_id}`,
      },
    }),
  });

  const cfPayload = (await cfRes.json().catch(() => ({}))) as {
    payment_session_id?: string;
    order_id?: string;
    message?: string;
  };
  if (!cfRes.ok || !cfPayload.payment_session_id) {
    throw new ApiError(502, cfPayload.message || "Cashfree order creation failed.");
  }

  return jsonResponse({
    order_id: cfPayload.order_id ?? orderId,
    payment_session_id: cfPayload.payment_session_id,
    order_amount: orderAmount,
    cashfree_env: cfg.envName,
  });
}

export async function handlePaymentsVerifyOrder(request: Request, env: Env): Promise<Response> {
  const user = await requireAuthenticatedUser(request, env);
  const rate = await checkRateLimit(env, "payments-verify", user.id, 30, 60);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many verification requests.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const cfg = getCashfreeConfig(env);
  if (!cfg.configured) {
    throw new ApiError(503, "Cashfree is not configured.");
  }

  const body = (await request.json().catch(() => null)) as { order_id?: string } | null;
  const orderId = body?.order_id?.trim() ?? "";
  if (!orderId) {
    throw new ApiError(400, "order_id is required.");
  }

  const cfRes = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
    headers: {
      "x-api-version": cfg.apiVersion,
      "x-client-id": cfg.appId,
      "x-client-secret": cfg.secretKey,
    },
  });
  const cfPayload = (await cfRes.json().catch(() => ({}))) as {
    order_id?: string;
    order_status?: string;
    order_amount?: number;
    message?: string;
  };
  if (!cfRes.ok) {
    throw new ApiError(502, cfPayload.message || "Unable to verify Cashfree order.");
  }

  return jsonResponse({
    order_id: cfPayload.order_id ?? orderId,
    order_status: cfPayload.order_status ?? "ACTIVE",
    paid: cfPayload.order_status === "PAID",
    order_amount: cfPayload.order_amount ?? 0,
  });
}

export async function handlePaymentsWebhook(request: Request, env: Env): Promise<Response> {
  const cfg = getCashfreeConfig(env);
  if (!cfg.configured) {
    throw new ApiError(503, "Cashfree webhook secret is not configured.");
  }

  const signature = request.headers.get("x-webhook-signature") ?? "";
  const timestamp = request.headers.get("x-webhook-timestamp") ?? "";
  const rawBody = await request.text();

  if (!signature || !timestamp) {
    throw new ApiError(401, "Missing Cashfree webhook signature headers.");
  }

  // Reject stale/replayed webhook timestamps outside ±5 minutes
  const rawTs = Number(timestamp);
  const tsMs = Number.isFinite(rawTs)
    ? rawTs < 1e12
      ? rawTs * 1000
      : rawTs
    : Date.parse(timestamp);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
    throw new ApiError(401, "Cashfree webhook timestamp is expired or invalid.");
  }

  const expectedSig = await computeCashfreeSignature(cfg.secretKey, timestamp, rawBody);
  if (!timingSafeEqual(signature, expectedSig)) {
    throw new ApiError(401, "Invalid Cashfree webhook signature.");
  }

  const payload = JSON.parse(rawBody || "{}") as {
    type?: string;
    data?: {
      order?: { order_id?: string };
      payment?: { cf_payment_id?: string | number; payment_status?: string };
    };
  };

  const eventType = payload.type ?? "UNKNOWN";
  const orderId = payload.data?.order?.order_id ?? null;
  const paymentId = payload.data?.payment?.cf_payment_id
    ? String(payload.data.payment.cf_payment_id)
    : null;
  const eventId = `${eventType}:${orderId ?? "none"}:${paymentId ?? timestamp}`;

  const { duplicate } = await claimWebhookEvent(env, eventId, eventType, orderId, payload);
  if (duplicate) {
    return jsonResponse({ ok: true, duplicate: true });
  }

  if (
    eventType === "PAYMENT_SUCCESS_WEBHOOK" &&
    orderId &&
    env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    const supabaseUrl = getSupabaseUrl(env);
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
    await fetch(
      `${supabaseUrl}/rest/v1/orders?gateway_order_id=eq.${encodeURIComponent(orderId)}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          payment_status: "paid",
          gateway_payment_id: paymentId,
          status: "confirmed",
          updated_at: new Date().toISOString(),
        }),
      },
    );
  }

  return jsonResponse({ ok: true, eventType, orderId });
}

export async function handlePaymentsRefund(request: Request, env: Env): Promise<Response> {
  await requireAdminUser(request, env);
  const cfg = getCashfreeConfig(env);
  if (!cfg.configured) {
    throw new ApiError(503, "Cashfree is not configured.");
  }

  const body = (await request.json().catch(() => null)) as {
    order_id?: string;
    refund_amount?: number;
    refund_note?: string;
  } | null;

  const orderId = body?.order_id?.trim() ?? "";
  const refundAmount = Number(body?.refund_amount ?? 0);
  if (!orderId || !Number.isFinite(refundAmount) || refundAmount <= 0) {
    throw new ApiError(400, "Valid order_id and positive refund_amount are required.");
  }

  const refundId = `ref_${Date.now()}`;
  const cfRes = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/refunds`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-version": cfg.apiVersion,
      "x-client-id": cfg.appId,
      "x-client-secret": cfg.secretKey,
    },
    body: JSON.stringify({
      refund_id: refundId,
      refund_amount: Number(refundAmount.toFixed(2)),
      refund_note: body?.refund_note?.trim() || "Admin issued refund",
    }),
  });
  const cfPayload = (await cfRes.json().catch(() => ({}))) as { message?: string };
  if (!cfRes.ok) {
    throw new ApiError(502, cfPayload.message || "Cashfree refund failed.");
  }

  return jsonResponse({ ok: true, refund: cfPayload });
}

const ALLOWED_ANALYTICS_EVENTS = new Set([
  "page_view",
  "add_to_cart",
  "checkout_started",
  "checkout_completed",
  "checkout_abandoned",
]);

export async function handleRecordAnalyticsEvent(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    event_name?: string;
    session_id?: string;
    page_path?: string;
    metadata?: Record<string, unknown>;
  } | null;

  const eventName = String(body?.event_name ?? "").trim();
  const sessionId = String(body?.session_id ?? "").trim().slice(0, 128);

  if (!ALLOWED_ANALYTICS_EVENTS.has(eventName) || sessionId.length < 6) {
    return jsonResponse({ ok: false, error: "Invalid analytics event payload." }, 400);
  }

  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);
  const pagePath = typeof body?.page_path === "string" ? body.page_path.slice(0, 240) : null;
  const metadata =
    body?.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
      ? body.metadata
      : {};

  await fetch(`${supabaseUrl}/rest/v1/storefront_analytics_events`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      session_id: sessionId,
      event_name: eventName,
      page_path: pagePath,
      metadata,
    }),
  }).catch(() => undefined);

  return jsonResponse({ ok: true }, 202);
}
