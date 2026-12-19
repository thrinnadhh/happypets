import { useEffect, useMemo, useState } from "react";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog } from "@/contexts/CatalogContext";
import { formatInr } from "@/lib/commerce";
import { uploadMediaToR2 } from "@/lib/mediaApi";
import {
  fetchAdminPetSpotlights,
  PET_SPOTLIGHT_DEFAULTS,
  PetSpotlight,
  updateAdminPetSpotlight,
} from "@/lib/petSpotlights";
import { supabase } from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";

const SLOT_TITLES: Record<string, string> = {
  hero_dog: "Hero Dog (Center)",
  hero_cat: "Hero Cat (Left)",
  hero_bird: "Hero Bird (Upper Right)",
  hero_corgi: "Hero Corgi (Lower Right)",
  section_rabbit: "Rabbit (Section Edge)",
  section_hamster: "Hamster (Section Edge)",
};

interface SlotDraft {
  food_image_url: string;
  food_image_key: string;
  product_id: string;
  custom_link_url: string;
  badge_label: string;
  anchor_x: number;
  anchor_y: number;
  food_scale: number;
  food_rotation: number;
  is_active: boolean;
}

function toDraft(slot: PetSpotlight): SlotDraft {
  return {
    food_image_url: slot.food_image_url ?? "",
    food_image_key: slot.food_image_key ?? "",
    product_id: slot.product_id ?? "",
    custom_link_url: slot.custom_link_url ?? "",
    badge_label: slot.badge_label ?? "",
    anchor_x: slot.anchor_x,
    anchor_y: slot.anchor_y,
    food_scale: slot.food_scale,
    food_rotation: slot.food_rotation,
    is_active: slot.is_active,
  };
}

export function AdminPetSpotlightsPage(): JSX.Element {
  const { user } = useAuth();
  const { products } = useCatalog();
  const [slots, setSlots] = useState<PetSpotlight[]>([]);
  const [drafts, setDrafts] = useState<Record<string, SlotDraft>>({});
  const [productSearch, setProductSearch] = useState<Record<string, string>>({});
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const rows = await fetchAdminPetSpotlights();
        setSlots(rows);
        const initialDrafts: Record<string, SlotDraft> = {};
        rows.forEach((row) => {
          initialDrafts[row.slot_key] = toDraft(row);
        });
        setDrafts(initialDrafts);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load pet spotlights.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const productById = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const updateDraft = (slotKey: string, patch: Partial<SlotDraft>): void => {
    setDrafts((prev) => ({
      ...prev,
      [slotKey]: { ...prev[slotKey], ...patch },
    }));
  };

  const handleUploadFood = async (slotKey: string, file: File): Promise<void> => {
    setError("");
    setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        throw new Error("Admin session expired. Please sign in again.");
      }

      const uploaded = await uploadMediaToR2(
        file,
        "mascots",
        token,
        (pct) => setUploadProgress((prev) => ({ ...prev, [slotKey]: pct })),
        { maxDimensionPx: 400, quality: 0.85 },
      );

      updateDraft(slotKey, {
        food_image_url: uploaded.url,
        food_image_key: uploaded.key,
      });
      setMessage(`Uploaded compact WebP (${Math.round(uploaded.size / 1024)} KB) for ${SLOT_TITLES[slotKey] ?? slotKey}. Click Save Slot to publish.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      window.setTimeout(() => {
        setUploadProgress((prev) => ({ ...prev, [slotKey]: 0 }));
      }, 600);
    }
  };

  const handleSaveSlot = async (slotKey: string, overrideDraft?: SlotDraft): Promise<void> => {
    const draft = overrideDraft ?? drafts[slotKey];
    if (!draft) return;

    setSavingKey(slotKey);
    setError("");
    setMessage("");
    try {
      const saved = await updateAdminPetSpotlight(slotKey, {
        food_image_url: draft.food_image_url.trim() || null,
        food_image_key: draft.food_image_key.trim() || null,
        product_id: draft.product_id.trim() || null,
        custom_link_url: draft.custom_link_url.trim() || null,
        badge_label: draft.badge_label.trim() || null,
        anchor_x: draft.anchor_x,
        anchor_y: draft.anchor_y,
        food_scale: draft.food_scale,
        food_rotation: draft.food_rotation,
        is_active: draft.is_active,
      });

      setSlots((prev) => prev.map((s) => (s.slot_key === slotKey ? saved : s)));
      setDrafts((prev) => ({ ...prev, [slotKey]: toDraft(saved) }));
      setMessage(`Saved ${SLOT_TITLES[slotKey] ?? slotKey} & refreshed live homepage cache.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save slot.");
    } finally {
      setSavingKey(null);
    }
  };

  const handleRemoveFood = async (slotKey: string): Promise<void> => {
    const draft = drafts[slotKey];
    if (!draft) return;
    const cleared: SlotDraft = {
      ...draft,
      food_image_url: "",
      food_image_key: "",
    };
    updateDraft(slotKey, cleared);
    await handleSaveSlot(slotKey, cleared);
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-6 lg:grid-cols-[260px_1fr] md:px-6">
        <Sidebar
          title={user?.shopName || "HappyPets Admin"}
          subtitle="Admin Panel"
          links={adminLinks}
        />

        <main className="space-y-6">
          <div className="card p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-ink">Homepage Pet &amp; Brand Food Showcase</h1>
                <p className="mt-1 text-sm text-muted">
                  Attach compact brand food packs directly to each pet&apos;s mouth or paws. Tip: transparent PNG or WebP cutouts look best and are auto-compressed to ≤400px WebP in Cloudflare R2.
                </p>
              </div>
            </div>

            {error ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </div>
            ) : null}
            {message ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                {message}
              </div>
            ) : null}
          </div>

          {loading ? (
            <Loader label="Loading pet showcase slots…" />
          ) : (
            <div className="grid gap-6 xl:grid-cols-2">
              {slots.map((slot) => {
                const draft = drafts[slot.slot_key] ?? toDraft(slot);
                const query = (productSearch[slot.slot_key] ?? "").trim().toLowerCase();
                const filteredProducts = products
                  .filter((p) =>
                    !query
                      ? true
                      : `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(query),
                  )
                  .slice(0, 40);
                const linkedProduct = draft.product_id ? productById.get(draft.product_id) : undefined;
                const progress = uploadProgress[slot.slot_key] ?? 0;
                const defaults = PET_SPOTLIGHT_DEFAULTS[slot.slot_key] ?? {
                  anchor_x: 50,
                  anchor_y: 50,
                  food_scale: 1,
                  food_rotation: 0,
                };

                return (
                  <section key={slot.slot_key} className="card space-y-4 p-5">
                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-3">
                      <div>
                        <h2 className="text-lg font-extrabold text-ink">
                          {SLOT_TITLES[slot.slot_key] ?? slot.pet_name}
                        </h2>
                        <p className="text-xs text-muted">
                          Slot: <code>{slot.slot_key}</code> · Pet: {slot.pet_name}
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-ink">
                        <input
                          type="checkbox"
                          checked={draft.is_active}
                          onChange={(e) => updateDraft(slot.slot_key, { is_active: e.target.checked })}
                          className="h-4 w-4 rounded accent-brand-500"
                        />
                        {draft.is_active ? "Active" : "Hidden"}
                      </label>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-[210px_1fr]">
                      {/* Live Pet + Mouth-Anchored Food Preview */}
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#f2e2cf] bg-gradient-to-br from-[#fdf7ed] to-[#fbe4cd] p-4">
                        <div className="relative h-40 w-40">
                          <img
                            src={slot.mascot_image_url}
                            alt={slot.pet_name}
                            className="h-full w-full object-contain drop-shadow-md"
                          />
                          {draft.food_image_url ? (
                            <div
                              style={{
                                left: `${draft.anchor_x}%`,
                                top: `${draft.anchor_y}%`,
                                transform: `translate(-50%, -50%) rotate(${draft.food_rotation}deg) scale(${draft.food_scale})`,
                              }}
                              className="pointer-events-none absolute z-10 w-[30%] max-w-[64px]"
                            >
                              <img
                                src={draft.food_image_url}
                                alt="Brand food preview"
                                className="h-auto w-full object-contain drop-shadow-md"
                              />
                              <span className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#38bdf8] bg-white/95 text-[11px] font-black text-[#0f172a] shadow-sm">
                                +
                              </span>
                            </div>
                          ) : null}
                        </div>
                        <p className="mt-2 text-center text-[11px] font-medium text-[#6e4e3a]">
                          {draft.food_image_url
                            ? "Live mouth-anchor preview"
                            : "No food pack assigned yet"}
                        </p>
                      </div>

                      {/* Controls */}
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="btn-primary cursor-pointer px-3.5 py-2 text-xs">
                            Upload Food Cutout
                            <input
                              type="file"
                              accept="image/png,image/webp,image/jpeg,image/avif"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleUploadFood(slot.slot_key, file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {linkedProduct?.image ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(slot.slot_key, {
                                  food_image_url: linkedProduct.image,
                                  food_image_key: "",
                                })
                              }
                              className="btn-secondary px-3 py-2 text-xs"
                            >
                              Use Product Image
                            </button>
                          ) : null}
                          {draft.food_image_url ? (
                            <button
                              type="button"
                              onClick={() => void handleRemoveFood(slot.slot_key)}
                              disabled={savingKey === slot.slot_key}
                              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Remove Food
                            </button>
                          ) : null}
                        </div>

                        {progress > 0 ? (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full bg-brand-500 transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        ) : null}

                        {/* Searchable Linked Product */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-ink">
                            Link Product (Food Packet + Add to Cart)
                          </label>
                          <p className="text-[11px] text-muted">
                            Clicking the <strong>+</strong> button on the food packet adds this linked product directly to the customer&apos;s cart.
                          </p>
                          <input
                            type="search"
                            value={productSearch[slot.slot_key] ?? ""}
                            onChange={(e) =>
                              setProductSearch((prev) => ({
                                ...prev,
                                [slot.slot_key]: e.target.value,
                              }))
                            }
                            placeholder="Filter products by name or brand…"
                            className="input w-full py-1.5 text-xs"
                          />
                          <select
                            value={draft.product_id}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              const picked = productById.get(nextId);
                              updateDraft(slot.slot_key, {
                                product_id: nextId,
                                badge_label:
                                  draft.badge_label || (picked ? picked.name : ""),
                              });
                            }}
                            className="input w-full py-1.5 text-xs"
                          >
                            <option value="">— No linked product (use custom link / category) —</option>
                            {filteredProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatInr(p.price)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-bold text-muted">Hover Tooltip</label>
                            <input
                              type="text"
                              value={draft.badge_label}
                              onChange={(e) =>
                                updateDraft(slot.slot_key, { badge_label: e.target.value })
                              }
                              placeholder="e.g. Royal Canin Puppy"
                              className="input mt-1 w-full py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-muted">
                              Fallback Custom Link
                            </label>
                            <input
                              type="text"
                              value={draft.custom_link_url}
                              onChange={(e) =>
                                updateDraft(slot.slot_key, { custom_link_url: e.target.value })
                              }
                              placeholder="/category/dog"
                              className="input mt-1 w-full py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Fine-Tune Mouth Position Sliders */}
                    <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-extrabold text-ink">Fine-Tune Mouth Position</p>
                        <button
                          type="button"
                          onClick={() => updateDraft(slot.slot_key, defaults)}
                          className="text-[11px] font-bold text-brand-700 hover:underline"
                        >
                          Reset to Mouth Default
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="text-[11px] font-semibold text-muted">
                          Horizontal X: {draft.anchor_x}%
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={draft.anchor_x}
                            onChange={(e) =>
                              updateDraft(slot.slot_key, { anchor_x: Number(e.target.value) })
                            }
                            className="mt-1 w-full accent-brand-500"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-muted">
                          Vertical Y: {draft.anchor_y}%
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={draft.anchor_y}
                            onChange={(e) =>
                              updateDraft(slot.slot_key, { anchor_y: Number(e.target.value) })
                            }
                            className="mt-1 w-full accent-brand-500"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-muted">
                          Size: {draft.food_scale.toFixed(2)}x
                          <input
                            type="range"
                            min={0.6}
                            max={1.4}
                            step={0.05}
                            value={draft.food_scale}
                            onChange={(e) =>
                              updateDraft(slot.slot_key, { food_scale: Number(e.target.value) })
                            }
                            className="mt-1 w-full accent-brand-500"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-muted">
                          Tilt: {draft.food_rotation}°
                          <input
                            type="range"
                            min={-35}
                            max={35}
                            step={1}
                            value={draft.food_rotation}
                            onChange={(e) =>
                              updateDraft(slot.slot_key, { food_rotation: Number(e.target.value) })
                            }
                            className="mt-1 w-full accent-brand-500"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleSaveSlot(slot.slot_key)}
                        disabled={savingKey === slot.slot_key}
                        className="btn-primary px-5 py-2 text-xs"
                      >
                        {savingKey === slot.slot_key ? "Saving…" : "Save Slot"}
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </PageTransition>
  );
}
