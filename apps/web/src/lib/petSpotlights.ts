import { supabase } from "./supabase";

export type PetSpotlightType = "dog" | "cat" | "bird" | "rabbit" | "hamster";

export interface PetSpotlightProductSummary {
  id: string;
  name: string;
  slug?: string | null;
  price_inr: number;
  discount?: number | null;
  images?: string[] | null;
}

export interface PetSpotlight {
  id: string;
  slot_key: string;
  pet_name: string;
  pet_type: PetSpotlightType;
  mascot_image_url: string;
  food_image_url: string | null;
  food_image_key: string | null;
  product_id: string | null;
  custom_link_url: string | null;
  badge_label: string | null;
  anchor_x: number;
  anchor_y: number;
  food_scale: number;
  food_rotation: number;
  is_active: boolean;
  updated_at?: string;
  product?: PetSpotlightProductSummary | null;
}

export const PET_SPOTLIGHT_DEFAULTS: Record<
  string,
  { anchor_x: number; anchor_y: number; food_scale: number; food_rotation: number }
> = {
  hero_dog: { anchor_x: 72, anchor_y: 44, food_scale: 1.0, food_rotation: -8 },
  hero_cat: { anchor_x: 78, anchor_y: 68, food_scale: 0.95, food_rotation: 6 },
  hero_bird: { anchor_x: 46, anchor_y: 80, food_scale: 0.95, food_rotation: 4 },
  hero_corgi: { anchor_x: 24, anchor_y: 52, food_scale: 0.95, food_rotation: -6 },
  section_rabbit: { anchor_x: 50, anchor_y: 66, food_scale: 0.9, food_rotation: 0 },
  section_hamster: { anchor_x: 50, anchor_y: 70, food_scale: 0.9, food_rotation: 0 },
};

function normalizeSpotlight(row: Record<string, unknown>): PetSpotlight {
  return {
    id: String(row.id ?? ""),
    slot_key: String(row.slot_key ?? ""),
    pet_name: String(row.pet_name ?? ""),
    pet_type: (row.pet_type as PetSpotlightType) ?? "dog",
    mascot_image_url: String(row.mascot_image_url ?? ""),
    food_image_url: typeof row.food_image_url === "string" ? row.food_image_url : null,
    food_image_key: typeof row.food_image_key === "string" ? row.food_image_key : null,
    product_id: typeof row.product_id === "string" ? row.product_id : null,
    custom_link_url: typeof row.custom_link_url === "string" ? row.custom_link_url : null,
    badge_label: typeof row.badge_label === "string" ? row.badge_label : null,
    anchor_x: Number(row.anchor_x ?? 50),
    anchor_y: Number(row.anchor_y ?? 50),
    food_scale: Number(row.food_scale ?? 1.0),
    food_rotation: Number(row.food_rotation ?? 0),
    is_active: row.is_active !== false,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
    product: (row.product as PetSpotlightProductSummary | null) ?? null,
  };
}

export async function fetchPublicPetSpotlights(): Promise<PetSpotlight[]> {
  try {
    const res = await fetch("/api/catalog/pet-spotlights");
    if (res.ok) {
      const payload = (await res.json()) as { spotlights?: Record<string, unknown>[] };
      if (Array.isArray(payload.spotlights)) {
        return payload.spotlights.map(normalizeSpotlight);
      }
    }
  } catch {
    // Fall back to direct Supabase REST when Worker route isn't running locally
  }

  const { data, error } = await supabase
    .from("homepage_pet_spotlights")
    .select(
      "id,slot_key,pet_name,pet_type,mascot_image_url,food_image_url,food_image_key,product_id,custom_link_url,badge_label,anchor_x,anchor_y,food_scale,food_rotation,is_active,updated_at,product:products(id,name,slug,price_inr,discount,images)",
    )
    .eq("is_active", true)
    .order("slot_key", { ascending: true });

  if (error || !data) {
    return [];
  }
  return (data as unknown as Record<string, unknown>[]).map(normalizeSpotlight);
}

export async function fetchAdminPetSpotlights(): Promise<PetSpotlight[]> {
  const { data, error } = await supabase
    .from("homepage_pet_spotlights")
    .select(
      "id,slot_key,pet_name,pet_type,mascot_image_url,food_image_url,food_image_key,product_id,custom_link_url,badge_label,anchor_x,anchor_y,food_scale,food_rotation,is_active,updated_at,product:products(id,name,slug,price_inr,discount,images)",
    )
    .order("slot_key", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(normalizeSpotlight);
}

export async function updateAdminPetSpotlight(
  slotKey: string,
  payload: {
    food_image_url: string | null;
    food_image_key: string | null;
    product_id: string | null;
    custom_link_url: string | null;
    badge_label: string | null;
    anchor_x: number;
    anchor_y: number;
    food_scale: number;
    food_rotation: number;
    is_active: boolean;
  },
): Promise<PetSpotlight> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error("Admin session expired. Please sign in again.");
  }

  const res = await fetch(`/api/admin/pet-spotlights/${encodeURIComponent(slotKey)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const body = (await res.json().catch(() => ({}))) as {
    spotlight?: Record<string, unknown>;
    error?: string;
  };
  if (!res.ok || !body.spotlight) {
    throw new Error(body.error || `Failed to save pet spotlight (${res.status}).`);
  }
  return normalizeSpotlight(body.spotlight);
}
