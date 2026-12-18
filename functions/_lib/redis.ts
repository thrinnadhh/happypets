import { Redis } from "@upstash/redis/cloudflare";
import type { Env } from "./env";

export const CACHE_KEYS = {
  products: "thp:v1:catalog:products",
  categories: "thp:v1:catalog:categories",
  banners: "thp:v1:catalog:banners",
  petSpotlights: "thp:v1:catalog:pet-spotlights",
  companies: "thp:v1:catalog:companies",
  personalized: (sig: string) => `thp:v1:catalog:personalized:${sig}`,
  personalizedIndex: "thp:v1:catalog:personalized:__index__",
  careHub: (petType: string) => `thp:v1:catalog:care:${petType}`,
  careHubIndex: "thp:v1:catalog:care:__index__",
  product: (id: string) => `thp:v1:product:${id}`,
  rateLimit: (route: string, identifier: string) => `thp:v1:ratelimit:${route}:${identifier}`,
} as const;

export type CacheStatus = "HIT" | "MISS" | "BYPASS";

export interface CacheResult<T> {
  value: T;
  cacheStatus: CacheStatus;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRedisClient(env: Env): Redis | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    return null;
  }

  return new Redis({
    url: url.replace(/^["']|["']$/g, "").replace(/\/+$/, ""),
    token: token.replace(/^["']|["']$/g, ""),
    retry: false,
  });
}

/**
 * Fail-open Cache-Aside wrapper: returns cached JSON on HIT, otherwise runs fetcher,
 * stores the result in Redis with TTL, and falls back directly to Supabase on any Redis error.
 */
export async function getOrSetCache<T>(
  env: Env,
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
  indexSetKey?: string,
): Promise<CacheResult<T>> {
  const redis = createRedisClient(env);
  if (!redis) {
    return {
      value: await fetcher(),
      cacheStatus: "BYPASS",
    };
  }

  try {
    const cached = await redis.get<T>(key);
    if (cached !== null && cached !== undefined) {
      return {
        value: cached,
        cacheStatus: "HIT",
      };
    }
  } catch (error) {
    console.warn(`[redis] cache read failed for ${key}, failing open:`, error);
    return {
      value: await fetcher(),
      cacheStatus: "BYPASS",
    };
  }

  const freshValue = await fetcher();

  try {
    await redis.set(key, freshValue, { ex: ttlSeconds });
    if (indexSetKey) {
      await redis.sadd(indexSetKey, key);
      await redis.expire(indexSetKey, Math.max(ttlSeconds * 2, 1800));
    }
  } catch (error) {
    console.warn(`[redis] cache write failed for ${key}:`, error);
  }

  return {
    value: freshValue,
    cacheStatus: "MISS",
  };
}

/**
 * Targeted cache invalidation using explicit DEL + tracked index sets (no KEYS * scans).
 */
export async function invalidateCatalogCache(
  env: Env,
  options?: {
    productId?: string;
    includeProducts?: boolean;
    includeCategories?: boolean;
    includeBanners?: boolean;
    includePetSpotlights?: boolean;
    includeCompanies?: boolean;
    includePersonalized?: boolean;
    includeCareHub?: boolean;
  },
): Promise<string[]> {
  const redis = createRedisClient(env);
  if (!redis) {
    return [];
  }

  const keysToDelete = new Set<string>();
  const includeAll =
    !options ||
    (!options.productId &&
      !options.includeProducts &&
      !options.includeCategories &&
      !options.includeBanners &&
      !options.includePetSpotlights &&
      !options.includeCompanies &&
      !options.includePersonalized &&
      !options.includeCareHub);

  if (includeAll || options.includeProducts || options.productId) {
    keysToDelete.add(CACHE_KEYS.products);
  }
  if (options?.productId) {
    keysToDelete.add(CACHE_KEYS.product(options.productId));
  }
  if (includeAll || options?.includeCategories) {
    keysToDelete.add(CACHE_KEYS.categories);
  }
  if (includeAll || options?.includeBanners) {
    keysToDelete.add(CACHE_KEYS.banners);
  }
  if (includeAll || options?.includePetSpotlights) {
    keysToDelete.add(CACHE_KEYS.petSpotlights);
  }
  if (includeAll || options?.includeCompanies || options?.includeProducts || options?.productId) {
    keysToDelete.add(CACHE_KEYS.companies);
  }

  if (
    includeAll ||
    options?.includePersonalized ||
    options?.includeCompanies ||
    options?.includeProducts ||
    options?.productId
  ) {
    try {
      const members = await redis.smembers(CACHE_KEYS.personalizedIndex);
      if (Array.isArray(members)) {
        for (const member of members) {
          if (typeof member === "string" && member) keysToDelete.add(member);
        }
      }
      keysToDelete.add(CACHE_KEYS.personalizedIndex);
    } catch {
      // Fail open
    }
  }

  if (includeAll || options?.includeCareHub) {
    try {
      const members = await redis.smembers(CACHE_KEYS.careHubIndex);
      if (Array.isArray(members)) {
        for (const member of members) {
          if (typeof member === "string" && member) keysToDelete.add(member);
        }
      }
      keysToDelete.add(CACHE_KEYS.careHubIndex);
    } catch {
      // Fail open
    }
  }

  const keys = Array.from(keysToDelete);
  if (!keys.length) {
    return [];
  }

  try {
    await redis.del(...keys);
    return keys;
  } catch (error) {
    console.warn("[redis] cache invalidation failed:", error);
    return [];
  }
}

/**
 * Fixed-window rate limiter in Redis. Fails open if Redis is unavailable.
 */
export async function checkRateLimit(
  env: Env,
  route: string,
  identifier: string,
  limit = 30,
  windowSeconds = 60,
): Promise<RateLimitResult> {
  const redis = createRedisClient(env);
  if (!redis) {
    return {
      allowed: true,
      limit,
      remaining: limit,
      retryAfterSeconds: 0,
    };
  }

  const safeId = identifier.replace(/[^a-zA-Z0-9._:-]/g, "_");
  const windowBucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `${CACHE_KEYS.rateLimit(route, safeId)}:${windowBucket}`;

  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }

    const remaining = Math.max(0, limit - count);
    const allowed = count <= limit;
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds));

    return {
      allowed,
      limit,
      remaining,
      retryAfterSeconds,
    };
  } catch (error) {
    console.warn(`[redis] rate limit check failed for ${route}, failing open:`, error);
    return {
      allowed: true,
      limit,
      remaining: limit,
      retryAfterSeconds: 0,
    };
  }
}
