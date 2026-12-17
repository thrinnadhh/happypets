import type { Env } from "../../../_lib/env";
import { ApiError, handleApiError, jsonResponse } from "../../../_lib/auth";
import { CACHE_KEYS, getOrSetCache } from "../../../_lib/redis";
import { fetchPublicProductByIdPayload } from "../../../_lib/supabase";

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  try {
    const id = String(params.id ?? "").trim();
    if (!id) {
      throw new ApiError(400, "Missing product id.");
    }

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
  } catch (error) {
    return handleApiError(error);
  }
};
