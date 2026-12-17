import type { Env } from "../../_lib/env";
import { handleApiError, jsonResponse } from "../../_lib/auth";
import { CACHE_KEYS, getOrSetCache } from "../../_lib/redis";
import { fetchPublicProductsPayload } from "../../_lib/supabase";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const result = await getOrSetCache(env, CACHE_KEYS.products, 300, () =>
      fetchPublicProductsPayload(env),
    );

    return jsonResponse(result.value, 200, {
      "X-Cache": result.cacheStatus,
      "Cache-Control": "public, max-age=60, s-maxage=300",
    });
  } catch (error) {
    return handleApiError(error);
  }
};
