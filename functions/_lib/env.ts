export interface Env {
  MEDIA_BUCKET: R2Bucket;
  R2_PUBLIC_BASE_URL?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export function getSupabaseUrl(env: Env): string {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? env.VITE_SUPABASE_URL;
  if (!url?.trim()) {
    throw new Error("SUPABASE_URL is not configured.");
  }
  return url.trim().replace(/\/+$/, "");
}

export function getSupabaseAnonKey(env: Env): string {
  const key = env.SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY;
  if (!key?.trim()) {
    throw new Error("SUPABASE_ANON_KEY is not configured.");
  }
  return key.trim();
}

export function getR2PublicBaseUrl(env: Env): string {
  const baseUrl = env.R2_PUBLIC_BASE_URL?.trim();
  if (!baseUrl) {
    throw new Error("R2_PUBLIC_BASE_URL is not configured.");
  }
  return baseUrl.replace(/\/+$/, "");
}
