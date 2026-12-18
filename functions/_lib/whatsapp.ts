import type { Env } from "./env";

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length >= 10) return digits;
  throw new Error("Enter a valid 10-digit WhatsApp mobile number.");
}

export async function hashOtp(phoneDigits: string, otp: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${phoneDigits}:${otp}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export function isWhatsAppConfigured(env: Env): boolean {
  return Boolean(env.WHATSAPP_ACCESS_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim());
}

export async function sendWhatsAppTemplate(
  env: Env,
  params: {
    to: string;
    templateName: string;
    bodyParams: string[];
    languageCode?: string;
  },
): Promise<{ sent: boolean; reason?: string; messageId?: string }> {
  const token = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    return { sent: false, reason: "WhatsApp Cloud API credentials are not configured." };
  }

  const version = env.WHATSAPP_GRAPH_VERSION?.trim() || "v22.0";
  const toDigits = normalizeWhatsAppPhone(params.to);

  const response = await fetch(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toDigits,
        type: "template",
        template: {
          name: params.templateName,
          language: { code: params.languageCode || "en" },
          components: params.bodyParams.length
            ? [
                {
                  type: "body",
                  parameters: params.bodyParams.map((text) => ({ type: "text", text })),
                },
              ]
            : [],
        },
      }),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    return {
      sent: false,
      reason: payload.error?.message || `WhatsApp API failed (${response.status})`,
    };
  }

  return {
    sent: true,
    messageId: payload.messages?.[0]?.id,
  };
}

export async function notifyAdminsWhatsApp(
  env: Env,
  templateName: string | undefined,
  bodyParams: string[],
): Promise<number> {
  if (!templateName?.trim() || !env.WHATSAPP_ADMIN_PHONES?.trim()) {
    return 0;
  }
  const phones = env.WHATSAPP_ADMIN_PHONES.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  let sentCount = 0;
  for (const phone of phones) {
    try {
      const res = await sendWhatsAppTemplate(env, {
        to: phone,
        templateName: templateName.trim(),
        bodyParams,
      });
      if (res.sent) sentCount += 1;
    } catch {
      // Ignore individual admin notification failure
    }
  }
  return sentCount;
}
