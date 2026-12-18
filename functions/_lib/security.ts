const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://sdk.cashfree.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https: https://media.thehappypets.in *.r2.dev https://*.r2.cloudflarestorage.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://media.thehappypets.in https://sandbox.cashfree.com https://api.cashfree.com https://api.tomtom.com https://*.tile.openstreetmap.org",
  "frame-src 'self' https://sandbox.cashfree.com https://api.cashfree.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://sandbox.cashfree.com https://api.cashfree.com",
  "object-src 'none'",
].join("; ");

export function withSecurityHeaders(response: Response): Response {
  const next = new Response(response.body, response);
  next.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  next.headers.set("X-Content-Type-Options", "nosniff");
  next.headers.set("X-Frame-Options", "DENY");
  next.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  next.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(self), browsing-topics=()",
  );
  next.headers.set("Content-Security-Policy", CSP_DIRECTIVES);
  return next;
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
