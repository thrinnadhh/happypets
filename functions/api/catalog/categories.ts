import type { Env } from "../../_lib/env";
import { handleApiError, jsonResponse } from "../../_lib/auth";
import { CACHE_KEYS, getOrSetCache } from "../../_lib/redis";
import { fetchPublicCategoriesPayload } from "../../_lib/supabase";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const result = await getOrSetCache(env, CACHE_KEYS.categories, 900, () =>
      fetchPublicCategoriesPayload(env),
    );

    return jsonResponse(
      { categories: result.value },
      200,
      {
        "X-Cache": result.cacheStatus,
        "Cache-Control": "public, max-age=120, s-maxage=900",
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
};
