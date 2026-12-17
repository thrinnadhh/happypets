import type { Env } from "../../_lib/env";
import { handleApiError, jsonResponse } from "../../_lib/auth";
import { CACHE_KEYS, getOrSetCache } from "../../_lib/redis";
import { fetchPublicBannersPayload } from "../../_lib/supabase";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const result = await getOrSetCache(env, CACHE_KEYS.banners, 600, () =>
      fetchPublicBannersPayload(env),
    );

    return jsonResponse(
      { banners: result.value },
      200,
      {
        "X-Cache": result.cacheStatus,
        "Cache-Control": "public, max-age=60, s-maxage=600",
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
};
