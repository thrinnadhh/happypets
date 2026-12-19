import { getSupabaseUrl, type Env } from "./env";

export interface CashfreeConfig {
  configured: boolean;
  envName: "sandbox" | "production";
  baseUrl: string;
  appId: string;
  secretKey: string;
  apiVersion: string;
}

export function getCashfreeConfig(env: Env): CashfreeConfig {
  const appId = env.CASHFREE_APP_ID?.trim() ?? "";
  const secretKey = env.CASHFREE_SECRET_KEY?.trim() ?? "";
  const isProd = (env.CASHFREE_ENV ?? "").trim().toLowerCase() === "production";
  return {
    configured: Boolean(appId && secretKey),
    envName: isProd ? "production" : "sandbox",
    baseUrl: isProd ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg",
    appId,
    secretKey,
    apiVersion: env.CASHFREE_API_VERSION?.trim() || "2023-08-01",
  };
}

export async function computeCashfreeSignature(
  secretKey: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}${rawBody}`),
  );
  const bytes = new Uint8Array(sigBuf);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Durable cross-isolate webhook idempotency backed by Supabase `public.webhook_events`.
 */
export async function claimWebhookEvent(
  env: Env,
  eventId: string,
  eventType: string,
  orderId: string | null,
  payload: unknown,
): Promise<{ duplicate: boolean }> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey) {
    // Fail closed so webhooks are never processed without durable idempotency
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for webhook idempotency.");
  }

  const supabaseUrl = getSupabaseUrl(env);
  const response = await fetch(`${supabaseUrl}/rest/v1/webhook_events`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify({
      event_id: eventId,
      provider: "cashfree",
      event_type: eventType,
      order_id: orderId,
      payload,
    }),
  });

  if (!response.ok) {
    throw new Error(`Webhook idempotency claim failed (${response.status}).`);
  }
  const inserted = (await response.json().catch(() => [])) as unknown[];
  return { duplicate: inserted.length === 0 };
}
