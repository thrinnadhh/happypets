import { invalidateCatalogCacheApi } from "@/lib/mediaApi";
import { supabase } from "@/lib/supabase";
import type {
  Company,
  FeedingGuideline,
  PetHealthGuide,
  PetLifeStage,
  PetProfile,
  PetSpecies,
} from "@/types";

export interface PersonalizedFeedResponse {
  petType: PetSpecies | null;
  lifeStage: PetLifeStage | null;
  concerns: string[];
  companies: Company[];
  products: Array<{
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
    priority_rank: number | null;
    target_pet_types: string[] | null;
    target_life_stages: string[] | null;
    health_tags: string[] | null;
    feeding_kcal_per_100g: number | null;
    feeding_notes: string | null;
    rating: number | null;
    category?: { name: string; slug: string } | null;
  }>;
}

export interface CareHubResponse {
  petType: PetSpecies | null;
  feedingGuidelines: FeedingGuideline[];
  healthGuides: PetHealthGuide[];
}

export interface AdminPetProfilesOverview {
  total: number;
  byPetType: Record<string, number>;
  topBreeds: Array<{ name: string; count: number }>;
  topConcerns: Array<{ name: string; count: number }>;
  profiles: PetProfile[];
}

export async function fetchPublicCompanies(): Promise<Company[]> {
  try {
    const res = await fetch("/api/catalog/companies");
    if (res.ok) {
      const data = (await res.json()) as { companies?: Company[] };
      if (Array.isArray(data.companies)) return data.companies;
    }
  } catch {
    // fallback below
  }
  if (!supabase) return [];
  const { data } = await supabase
    .from("companies")
    .select("id,name,slug,logo_url,logo_key,description,supported_pet_types,priority_rank,is_featured,is_active")
    .eq("is_active", true)
    .order("priority_rank", { ascending: true })
    .order("name", { ascending: true });
  return (data ?? []) as Company[];
}

export async function fetchPersonalizedFeed(params: {
  petType?: PetSpecies | null;
  lifeStage?: PetLifeStage | null;
  concerns?: string[];
}): Promise<PersonalizedFeedResponse | null> {
  const qs = new URLSearchParams();
  if (params.petType) qs.set("petType", params.petType);
  if (params.lifeStage) qs.set("lifeStage", params.lifeStage);
  if (params.concerns?.length) qs.set("concerns", params.concerns.join(","));
  try {
    const res = await fetch(`/api/catalog/personalized?${qs.toString()}`);
    if (!res.ok) return null;
    return (await res.json()) as PersonalizedFeedResponse;
  } catch {
    return null;
  }
}

export async function fetchCareHub(petType?: PetSpecies | null): Promise<CareHubResponse> {
  const qs = petType ? `?petType=${encodeURIComponent(petType)}` : "";
  try {
    const res = await fetch(`/api/catalog/care-hub${qs}`);
    if (res.ok) {
      return (await res.json()) as CareHubResponse;
    }
  } catch {
    // fallback below
  }
  if (!supabase) return { petType: petType ?? null, feedingGuidelines: [], healthGuides: [] };
  let feedingQuery = supabase
    .from("feeding_guidelines")
    .select("*, company:companies(id,name,slug), product:products(id,name)")
    .eq("is_active", true)
    .order("priority_rank", { ascending: true })
    .order("min_weight_kg", { ascending: true });
  if (petType) feedingQuery = feedingQuery.eq("pet_type", petType);

  const [feedingRes, guidesRes] = await Promise.all([
    feedingQuery,
    supabase
      .from("pet_health_guides")
      .select("*")
      .eq("is_active", true)
      .order("priority_rank", { ascending: true }),
  ]);

  const guides = ((guidesRes.data ?? []) as PetHealthGuide[]).filter(
    (g) => !petType || (g.pet_types ?? []).includes(petType),
  );
  return {
    petType: petType ?? null,
    feedingGuidelines: (feedingRes.data ?? []) as FeedingGuideline[],
    healthGuides: guides,
  };
}

// ---------------------------------------------------------------------------
// Customer Pet Profiles (Supabase sync)
// ---------------------------------------------------------------------------

export async function fetchUserPetProfiles(userId: string): Promise<PetProfile[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pet_profiles")
    .select("*")
    .eq("user_id", userId)
    .order("is_active_profile", { ascending: false })
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as PetProfile[];
}

export async function saveUserPetProfile(
  userId: string,
  profile: Omit<PetProfile, "id" | "user_id" | "is_guest"> & { id?: string },
): Promise<PetProfile> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const payload = {
    user_id: userId,
    pet_name: profile.pet_name.trim(),
    pet_type: profile.pet_type,
    breed: profile.breed?.trim() || null,
    age_months: profile.age_months ?? null,
    life_stage: profile.life_stage,
    weight_kg: profile.weight_kg ?? null,
    activity_level: profile.activity_level,
    health_concerns: profile.health_concerns ?? [],
    avatar_url: profile.avatar_url ?? null,
    is_active_profile: profile.is_active_profile,
  };

  if (profile.is_active_profile) {
    await supabase
      .from("pet_profiles")
      .update({ is_active_profile: false })
      .eq("user_id", userId);
  }

  if (profile.id && !profile.id.startsWith("guest-")) {
    const { data, error } = await supabase
      .from("pet_profiles")
      .update(payload)
      .eq("id", profile.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return data as PetProfile;
  }

  const { data, error } = await supabase
    .from("pet_profiles")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as PetProfile;
}

export async function setActiveUserPetProfile(userId: string, profileId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from("pet_profiles").update({ is_active_profile: false }).eq("user_id", userId);
  await supabase
    .from("pet_profiles")
    .update({ is_active_profile: true })
    .eq("id", profileId)
    .eq("user_id", userId);
}

export async function deleteUserPetProfile(userId: string, profileId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("pet_profiles")
    .delete()
    .eq("id", profileId)
    .eq("user_id", userId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Admin Companies, Rankings, Feeding Guidelines, Health Guides & Overview
// ---------------------------------------------------------------------------

export async function adminFetchAllCompanies(): Promise<Company[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("companies")
    .select("*")
    .order("priority_rank", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Company[];
}

export async function adminFetchProductsForRanking(): Promise<
  Array<{
    id: string;
    name: string;
    brand: string | null;
    company_id: string | null;
    priority_rank: number;
    position: number;
    price_inr: number;
    stock_quantity: number;
    images: string[] | null;
    is_active: boolean;
    target_pet_types: string[];
    target_life_stages: string[];
    health_tags: string[];
    feeding_kcal_per_100g: number | null;
    feeding_notes: string | null;
  }>
> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("products")
    .select(
      "id,name,brand,company_id,priority_rank,position,price_inr,stock_quantity,images,is_active,target_pet_types,target_life_stages,health_tags,feeding_kcal_per_100g,feeding_notes",
    )
    .order("priority_rank", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Array<{
    id: string;
    name: string;
    brand: string | null;
    company_id: string | null;
    priority_rank: number;
    position: number;
    price_inr: number;
    stock_quantity: number;
    images: string[] | null;
    is_active: boolean;
    target_pet_types: string[];
    target_life_stages: string[];
    health_tags: string[];
    feeding_kcal_per_100g: number | null;
    feeding_notes: string | null;
  }>;
}

export async function adminCreateCompany(
  accessToken: string,
  payload: Partial<Company> & { name: string },
): Promise<Company> {
  const res = await fetch("/api/admin/companies", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { company?: Company; error?: string };
  if (!res.ok || !data.company) {
    throw new Error(data.error || `Failed to create company (${res.status})`);
  }
  return data.company;
}

export async function adminUpdateCompany(
  accessToken: string,
  id: string,
  payload: Partial<Company>,
): Promise<Company> {
  const res = await fetch(`/api/admin/companies/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { company?: Company; error?: string };
  if (!res.ok || !data.company) {
    throw new Error(data.error || `Failed to update company (${res.status})`);
  }
  return data.company;
}

export async function adminDeleteCompany(accessToken: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/companies/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Failed to delete company (${res.status})`);
  }
}

export async function adminSaveRankings(
  accessToken: string,
  payload: {
    companies?: Array<{ id: string; priority_rank: number; is_featured?: boolean }>;
    products?: Array<{
      id: string;
      priority_rank?: number;
      company_id?: string | null;
      target_pet_types?: string[];
      target_life_stages?: string[];
      health_tags?: string[];
      feeding_kcal_per_100g?: number | null;
      feeding_notes?: string | null;
    }>;
  },
): Promise<void> {
  const res = await fetch("/api/admin/rankings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Failed to save rankings (${res.status})`);
  }
}

export async function adminFetchFeedingGuidelines(): Promise<FeedingGuideline[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("feeding_guidelines")
    .select("*, company:companies(id,name,slug), product:products(id,name)")
    .order("pet_type", { ascending: true })
    .order("life_stage", { ascending: true })
    .order("min_weight_kg", { ascending: true });
  if (error) throw error;
  return (data ?? []) as FeedingGuideline[];
}

export async function adminSaveFeedingGuideline(
  accessToken: string,
  row: Omit<FeedingGuideline, "id" | "company" | "product"> & { id?: string },
): Promise<void> {
  if (!supabase) throw new Error("Supabase not configured.");
  const payload = {
    pet_type: row.pet_type,
    life_stage: row.life_stage,
    company_id: row.company_id || null,
    product_id: row.product_id || null,
    min_weight_kg: Number(row.min_weight_kg),
    max_weight_kg: Number(row.max_weight_kg),
    daily_grams_min: Math.round(Number(row.daily_grams_min)),
    daily_grams_max: Math.round(Number(row.daily_grams_max)),
    meals_per_day: Math.round(Number(row.meals_per_day)),
    hydration_ml_hint: row.hydration_ml_hint?.trim() || null,
    notes: row.notes?.trim() || null,
    priority_rank: Math.round(Number(row.priority_rank || 100)),
    is_active: row.is_active !== false,
  };
  const { error } = row.id
    ? await supabase.from("feeding_guidelines").update(payload).eq("id", row.id)
    : await supabase.from("feeding_guidelines").insert(payload);
  if (error) throw error;
  await invalidateCatalogCacheApi(accessToken, { includeCareHub: true });
}

export async function adminDeleteFeedingGuideline(accessToken: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("feeding_guidelines").delete().eq("id", id);
  if (error) throw error;
  await invalidateCatalogCacheApi(accessToken, { includeCareHub: true });
}

export async function adminFetchHealthGuides(): Promise<PetHealthGuide[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("pet_health_guides")
    .select("*")
    .order("priority_rank", { ascending: true })
    .order("title", { ascending: true });
  if (error) throw error;
  return (data ?? []) as PetHealthGuide[];
}

export async function adminSaveHealthGuide(
  accessToken: string,
  guide: Omit<PetHealthGuide, "id" | "updated_at"> & { id?: string },
): Promise<void> {
  if (!supabase) throw new Error("Supabase not configured.");
  const payload = {
    slug: guide.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
    title: guide.title.trim(),
    category: guide.category,
    pet_types: guide.pet_types,
    severity_default: guide.severity_default,
    normal_baseline: guide.normal_baseline?.trim() || null,
    how_to_check_steps: guide.how_to_check_steps,
    symptom_checklist: guide.symptom_checklist,
    home_care_tips: guide.home_care_tips,
    when_to_visit_vet: guide.when_to_visit_vet,
    recommended_health_tags: guide.recommended_health_tags,
    priority_rank: Math.round(Number(guide.priority_rank || 100)),
    is_active: guide.is_active !== false,
  };
  const { error } = guide.id
    ? await supabase.from("pet_health_guides").update(payload).eq("id", guide.id)
    : await supabase.from("pet_health_guides").insert(payload);
  if (error) throw error;
  await invalidateCatalogCacheApi(accessToken, { includeCareHub: true });
}

export async function adminDeleteHealthGuide(accessToken: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("pet_health_guides").delete().eq("id", id);
  if (error) throw error;
  await invalidateCatalogCacheApi(accessToken, { includeCareHub: true });
}

export async function adminFetchPetProfilesOverview(
  accessToken: string,
): Promise<AdminPetProfilesOverview> {
  const res = await fetch("/api/admin/pet-profiles", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as AdminPetProfilesOverview & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load pet profiles (${res.status})`);
  }
  return data;
}
