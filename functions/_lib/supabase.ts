import { getSupabaseAnonKey, getSupabaseUrl, type Env } from "./env";

const PRODUCT_SELECT =
  "id, shop_id, category_id, name, description, brand, price_inr, discount, stock_quantity, weight, packet_count, is_sample, life_stage, product_type, images, tags, rating, display_section, position, manufacture_date, expiry_date, sold_count, revenue, created_at, category:categories(name, slug)";

export async function fetchSupabasePublicRest<T>(env: Env, pathAndQuery: string): Promise<T> {
  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathAndQuery}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Supabase REST query failed (${response.status}): ${body || response.statusText}`);
  }

  return (await response.json()) as T;
}

export async function fetchPublicProductsPayload(env: Env): Promise<{
  products: unknown[];
  inventories: unknown[];
}> {
  const products = await fetchSupabasePublicRest<unknown[]>(
    env,
    `products?select=${encodeURIComponent(PRODUCT_SELECT)}&is_active=eq.true&order=position.asc,name.asc`,
  );

  let inventories: unknown[] = [];
  try {
    inventories = await fetchSupabasePublicRest<unknown[]>(
      env,
      "product_shop_inventory?select=id,product_id,shop_id,stock_quantity,is_active,shop:shops(id,name,status,origin_lat,origin_lng)&is_active=eq.true",
    );
  } catch {
    inventories = [];
  }

  return { products, inventories };
}

export async function fetchPublicProductByIdPayload(
  env: Env,
  productId: string,
): Promise<{ product: unknown | null; inventories: unknown[] }> {
  const rows = await fetchSupabasePublicRest<unknown[]>(
    env,
    `products?select=${encodeURIComponent(PRODUCT_SELECT)}&id=eq.${encodeURIComponent(productId)}&is_active=eq.true&limit=1`,
  );
  const product = rows[0] ?? null;
  if (!product) {
    return { product: null, inventories: [] };
  }

  let inventories: unknown[] = [];
  try {
    inventories = await fetchSupabasePublicRest<unknown[]>(
      env,
      `product_shop_inventory?select=id,product_id,shop_id,stock_quantity,is_active,shop:shops(id,name,status,origin_lat,origin_lng)&product_id=eq.${encodeURIComponent(productId)}&is_active=eq.true`,
    );
  } catch {
    inventories = [];
  }

  return { product, inventories };
}

export async function fetchPublicCategoriesPayload(env: Env): Promise<unknown[]> {
  return fetchSupabasePublicRest<unknown[]>(
    env,
    "categories?select=id,name,slug,pet_type,image_url,sort_order&order=sort_order.asc",
  );
}

export async function fetchPublicBannersPayload(env: Env): Promise<unknown[]> {
  return fetchSupabasePublicRest<unknown[]>(
    env,
    "banners?select=id,image_url,position&order=position.asc",
  );
}
