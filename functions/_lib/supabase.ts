import { getSupabaseAnonKey, getSupabaseUrl, type Env } from "./env";

const PRODUCT_SELECT =
  "id, shop_id, category_id, company_id, name, description, brand, price_inr, discount, stock_quantity, weight, packet_count, is_sample, life_stage, product_type, images, tags, rating, display_section, position, priority_rank, target_pet_types, target_life_stages, health_tags, feeding_kcal_per_100g, feeding_notes, manufacture_date, expiry_date, sold_count, revenue, created_at, category:categories(name, slug)";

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

const PET_SPOTLIGHT_SELECT =
  "id,slot_key,pet_name,pet_type,mascot_image_url,food_image_url,food_image_key,product_id,custom_link_url,badge_label,anchor_x,anchor_y,food_scale,food_rotation,is_active,updated_at,product:products(id,name,slug,price_inr,discount,images)";

export async function fetchPublicPetSpotlightsPayload(env: Env): Promise<unknown[]> {
  return fetchSupabasePublicRest<unknown[]>(
    env,
    `homepage_pet_spotlights?select=${encodeURIComponent(PET_SPOTLIGHT_SELECT)}&is_active=eq.true&order=slot_key.asc`,
  );
}

export async function fetchPetSpotlightForAdmin(
  env: Env,
  accessToken: string,
  slotKey: string,
): Promise<{ food_image_key?: string | null } | null> {
  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);
  const response = await fetch(
    `${supabaseUrl}/rest/v1/homepage_pet_spotlights?select=id,slot_key,food_image_key&slot_key=eq.${encodeURIComponent(slotKey)}&limit=1`,
    {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{ food_image_key?: string | null }>;
  return rows[0] ?? null;
}

export async function updatePetSpotlightWithAdminToken(
  env: Env,
  accessToken: string,
  slotKey: string,
  patch: Record<string, unknown>,
): Promise<unknown> {
  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);
  const response = await fetch(
    `${supabaseUrl}/rest/v1/homepage_pet_spotlights?slot_key=eq.${encodeURIComponent(slotKey)}&select=${encodeURIComponent(PET_SPOTLIGHT_SELECT)}`,
    {
      method: "PATCH",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(patch),
    },
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Failed to update pet spotlight (${response.status}): ${body || response.statusText}`);
  }

  const rows = (await response.json()) as unknown[];
  if (!rows.length) {
    throw new Error(`Pet spotlight slot '${slotKey}' not found.`);
  }
  return rows[0];
}

// ---------------------------------------------------------------------------
// Companies, Personalized Ranking, Care Hub & Admin Helpers
// ---------------------------------------------------------------------------

export interface PublicCompanyRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  logo_key: string | null;
  description: string | null;
  supported_pet_types: string[];
  priority_rank: number;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RankableProductRow {
  id: string;
  company_id: string | null;
  name: string;
  brand: string | null;
  price_inr: number;
  discount: number | null;
  stock_quantity: number;
  images: string[] | null;
  weight: string | null;
  life_stage: string | null;
  product_type: string | null;
  position: number | null;
  priority_rank: number | null;
  target_pet_types: string[] | null;
  target_life_stages: string[] | null;
  health_tags: string[] | null;
  feeding_kcal_per_100g: number | null;
  feeding_notes: string | null;
  tags: string[] | null;
  rating: number | null;
  created_at: string | null;
  category?: { name: string; slug: string } | null;
}

const COMPANY_SELECT =
  "id,name,slug,logo_url,logo_key,description,supported_pet_types,priority_rank,is_featured,is_active,created_at,updated_at";

const FEEDING_GUIDELINE_SELECT =
  "id,pet_type,life_stage,company_id,product_id,min_weight_kg,max_weight_kg,daily_grams_min,daily_grams_max,meals_per_day,hydration_ml_hint,notes,priority_rank,is_active,company:companies(id,name,slug),product:products(id,name)";

const HEALTH_GUIDE_SELECT =
  "id,slug,title,category,pet_types,severity_default,normal_baseline,how_to_check_steps,symptom_checklist,home_care_tips,when_to_visit_vet,recommended_health_tags,priority_rank,is_active,updated_at";

export async function fetchPublicCompaniesPayload(env: Env): Promise<{
  companies: Array<
    PublicCompanyRow & {
      product_count: number;
      top_products: RankableProductRow[];
    }
  >;
}> {
  const [companies, products] = await Promise.all([
    fetchSupabasePublicRest<PublicCompanyRow[]>(
      env,
      `companies?select=${encodeURIComponent(COMPANY_SELECT)}&is_active=eq.true&order=priority_rank.asc,name.asc`,
    ),
    fetchSupabasePublicRest<RankableProductRow[]>(
      env,
      `products?select=${encodeURIComponent(PRODUCT_SELECT)}&is_active=eq.true&order=priority_rank.asc,position.asc,name.asc`,
    ),
  ]);

  const byCompany = new Map<string, RankableProductRow[]>();
  for (const product of products) {
    if (!product.company_id) continue;
    const list = byCompany.get(product.company_id) ?? [];
    list.push(product);
    byCompany.set(product.company_id, list);
  }

  return {
    companies: companies.map((company) => {
      const list = (byCompany.get(company.id) ?? []).sort(
        (a, b) => (a.priority_rank ?? 100) - (b.priority_rank ?? 100),
      );
      return {
        ...company,
        product_count: list.length,
        top_products: list.slice(0, 6),
      };
    }),
  };
}

export async function fetchPersonalizedCatalogPayload(
  env: Env,
  params: {
    petType: string | null;
    lifeStage: string | null;
    concerns: string[];
  },
): Promise<{
  petType: string | null;
  lifeStage: string | null;
  concerns: string[];
  companies: Array<PublicCompanyRow & { product_count: number; matches_pet: boolean }>;
  products: RankableProductRow[];
}> {
  const [companies, products] = await Promise.all([
    fetchSupabasePublicRest<PublicCompanyRow[]>(
      env,
      `companies?select=${encodeURIComponent(COMPANY_SELECT)}&is_active=eq.true&order=priority_rank.asc,name.asc`,
    ),
    fetchSupabasePublicRest<RankableProductRow[]>(
      env,
      `products?select=${encodeURIComponent(PRODUCT_SELECT)}&is_active=eq.true`,
    ),
  ]);

  const companyMap = new Map<string, PublicCompanyRow>();
  const productCountMap = new Map<string, number>();
  for (const c of companies) companyMap.set(c.id, c);
  for (const p of products) {
    if (p.company_id) productCountMap.set(p.company_id, (productCountMap.get(p.company_id) ?? 0) + 1);
  }

  const petType = params.petType?.toLowerCase().trim() || null;
  const lifeStage = params.lifeStage?.toLowerCase().trim() || null;
  const concernSet = new Set(params.concerns.map((c) => c.toLowerCase().trim()).filter(Boolean));

  const rankedCompanies = companies
    .map((c) => ({
      ...c,
      product_count: productCountMap.get(c.id) ?? 0,
      matches_pet: !petType || (c.supported_pet_types ?? []).includes(petType),
    }))
    .sort((a, b) => {
      if (a.matches_pet !== b.matches_pet) return a.matches_pet ? -1 : 1;
      if (a.priority_rank !== b.priority_rank) return a.priority_rank - b.priority_rank;
      if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  const scoreProduct = (p: RankableProductRow) => {
    const petTypes = p.target_pet_types ?? [];
    const lifeStages = p.target_life_stages ?? [];
    const tags = p.health_tags ?? [];
    const petMatch = !petType || petTypes.includes(petType) ? 1 : 0;
    const stageMatch = !lifeStage || lifeStages.includes(lifeStage) || lifeStages.includes("all") ? 1 : 0;
    let concernMatches = 0;
    if (concernSet.size > 0) {
      for (const tag of tags) {
        if (concernSet.has(tag.toLowerCase())) concernMatches += 1;
      }
    }
    const companyRank = p.company_id ? (companyMap.get(p.company_id)?.priority_rank ?? 100) : 100;
    const productRank = p.priority_rank ?? 100;
    const featuredBonus = p.company_id && companyMap.get(p.company_id)?.is_featured ? 1 : 0;
    const createdAt = p.created_at ? Date.parse(p.created_at) : 0;
    return { petMatch, stageMatch, concernMatches, companyRank, productRank, featuredBonus, createdAt };
  };

  const rankedProducts = [...products].sort((a, b) => {
    const sa = scoreProduct(a);
    const sb = scoreProduct(b);
    if (sa.petMatch !== sb.petMatch) return sb.petMatch - sa.petMatch;
    if (sa.stageMatch !== sb.stageMatch) return sb.stageMatch - sa.stageMatch;
    if (sa.concernMatches !== sb.concernMatches) return sb.concernMatches - sa.concernMatches;
    if (sa.companyRank !== sb.companyRank) return sa.companyRank - sb.companyRank;
    if (sa.productRank !== sb.productRank) return sa.productRank - sb.productRank;
    if (sa.featuredBonus !== sb.featuredBonus) return sb.featuredBonus - sa.featuredBonus;
    return sb.createdAt - sa.createdAt;
  });

  return {
    petType,
    lifeStage,
    concerns: Array.from(concernSet),
    companies: rankedCompanies,
    products: rankedProducts,
  };
}

export async function fetchPublicCareHubPayload(
  env: Env,
  petType: string | null,
): Promise<{
  petType: string | null;
  feedingGuidelines: unknown[];
  healthGuides: unknown[];
  careDocuments: unknown[];
}> {
  const feedingQuery = petType
    ? `feeding_guidelines?select=${encodeURIComponent(FEEDING_GUIDELINE_SELECT)}&is_active=eq.true&pet_type=eq.${encodeURIComponent(petType)}&order=priority_rank.asc,min_weight_kg.asc`
    : `feeding_guidelines?select=${encodeURIComponent(FEEDING_GUIDELINE_SELECT)}&is_active=eq.true&order=pet_type.asc,priority_rank.asc,min_weight_kg.asc`;

  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const careDocsPromise: Promise<Array<{ pet_types?: string[] }>> = serviceKey
    ? fetch(
        `${getSupabaseUrl(env)}/rest/v1/care_documents?select=id,title,doc_type,category,pet_types,summary,body_content,pdf_url,pdf_size_bytes,author_name,created_at&status=eq.published&order=created_at.desc&limit=50`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        },
      )
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => (Array.isArray(d) ? d : []))
        .catch(() => [])
    : Promise.resolve([]);

  const [feedingGuidelines, allHealthGuides, allCareDocs] = await Promise.all([
    fetchSupabasePublicRest<unknown[]>(env, feedingQuery),
    fetchSupabasePublicRest<Array<{ pet_types?: string[] }>>(
      env,
      `pet_health_guides?select=${encodeURIComponent(HEALTH_GUIDE_SELECT)}&is_active=eq.true&order=priority_rank.asc,title.asc`,
    ),
    careDocsPromise,
  ]);

  const healthGuides = petType
    ? allHealthGuides.filter((g) => (g.pet_types ?? []).includes(petType))
    : allHealthGuides;

  const careDocuments = petType
    ? allCareDocs.filter((d) => (d.pet_types ?? []).includes(petType))
    : allCareDocs;

  return {
    petType,
    feedingGuidelines,
    healthGuides,
    careDocuments,
  };
}

export async function adminSupabaseRequest<T>(
  env: Env,
  accessToken: string,
  pathAndQuery: string,
  init: RequestInit = {},
): Promise<T> {
  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);
  const response = await fetch(`${supabaseUrl}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Supabase admin request failed (${response.status}): ${body || response.statusText}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
