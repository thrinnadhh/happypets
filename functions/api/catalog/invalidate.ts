import type { Env } from "../../_lib/env";
import { handleApiError, jsonResponse, requireAdminUser } from "../../_lib/auth";
import { invalidateCatalogCache } from "../../_lib/redis";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    await requireAdminUser(request, env);

    const body = (await request.json().catch(() => ({}))) as {
      productId?: string;
      includeProducts?: boolean;
      includeCategories?: boolean;
      includeBanners?: boolean;
    };

    const invalidated = await invalidateCatalogCache(env, body);
    return jsonResponse({
      invalidated,
    });
  } catch (error) {
    return handleApiError(error);
  }
};
