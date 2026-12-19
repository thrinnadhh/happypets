import { FormEvent, useEffect, useMemo, useState } from "react";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import {
  adminCreateCompany,
  adminDeleteCompany,
  adminFetchAllCompanies,
  adminFetchProductsForRanking,
  adminSaveRankings,
  adminUpdateCompany,
} from "@/lib/careHub";
import { formatInr } from "@/lib/commerce";
import { uploadMediaToR2 } from "@/lib/mediaApi";
import { adminLinks } from "@/pages/admin/navigation";
import {
  HEALTH_CONCERN_OPTIONS,
  PET_SPECIES_OPTIONS,
  type Company,
  type PetLifeStage,
  type PetSpecies,
} from "@/types";

type AdminRankProduct = {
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
};

export function AdminCompaniesRankingsPage(): JSX.Element {
  const { token } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<AdminRankProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [expandedCompanyId, setExpandedCompanyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [petFilter, setPetFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("priority");

  // Company form
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [cName, setCName] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [cLogoUrl, setCLogoUrl] = useState("");
  const [cLogoKey, setCLogoKey] = useState("");
  const [cPetTypes, setCPetTypes] = useState<PetSpecies[]>(["dog", "cat"]);
  const [cRank, setCRank] = useState("100");
  const [cFeatured, setCFeatured] = useState(false);
  const [cActive, setCActive] = useState(true);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Preview Ranking as Pet Profile
  const [previewPet, setPreviewPet] = useState<PetSpecies>("dog");
  const [previewStage, setPreviewStage] = useState<PetLifeStage>("puppy_kitten");
  const [previewConcern, setPreviewConcern] = useState<string>("");

  const loadAll = async (): Promise<void> => {
    setLoading(true);
    try {
      const [coList, prodList] = await Promise.all([
        adminFetchAllCompanies(),
        adminFetchProductsForRanking(),
      ]);
      setCompanies(coList);
      setProducts(prodList);
      if (!expandedCompanyId && coList.length > 0) setExpandedCompanyId(coList[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load companies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openNewCompany = (): void => {
    setEditingCompany(null);
    setCName("");
    setCDesc("");
    setCLogoUrl("");
    setCLogoKey("");
    setCPetTypes(["dog", "cat"]);
    setCRank("100");
    setCFeatured(false);
    setCActive(true);
    setShowCompanyForm(true);
  };

  const openEditCompany = (co: Company): void => {
    setEditingCompany(co);
    setCName(co.name);
    setCDesc(co.description ?? "");
    setCLogoUrl(co.logo_url ?? "");
    setCLogoKey(co.logo_key ?? "");
    setCPetTypes(co.supported_pet_types ?? ["dog"]);
    setCRank(String(co.priority_rank));
    setCFeatured(co.is_featured);
    setCActive(co.is_active);
    setShowCompanyForm(true);
  };

  const handleLogoUpload = async (file: File | null): Promise<void> => {
    if (!file || !token) return;
    setUploadingLogo(true);
    setError("");
    try {
      const res = await uploadMediaToR2(file, "companies", token, undefined, {
        maxDimensionPx: 400,
        quality: 0.85,
      });
      setCLogoUrl(res.url);
      setCLogoKey(res.key);
      setMessage("Logo uploaded to Cloudflare R2 (WebP). Save company to persist & clean up old logo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveCompany = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!token || !cName.trim()) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        name: cName.trim(),
        description: cDesc.trim() || null,
        logo_url: cLogoUrl.trim() || null,
        logo_key: cLogoKey.trim() || null,
        supported_pet_types: cPetTypes,
        priority_rank: Number(cRank) || 100,
        is_featured: cFeatured,
        is_active: cActive,
      };
      if (editingCompany) {
        await adminUpdateCompany(token, editingCompany.id, payload);
        setMessage(`Updated ${cName.trim()} and refreshed Redis cache.`);
      } else {
        await adminCreateCompany(token, payload);
        setMessage(`Created ${cName.trim()} and refreshed Redis cache.`);
      }
      setShowCompanyForm(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save company.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCompany = async (co: Company): Promise<void> => {
    if (!token) return;
    if (!window.confirm(`Delete company "${co.name}"? Products will remain unassigned.`)) return;
    try {
      await adminDeleteCompany(token, co.id);
      setMessage(`Deleted ${co.name} and cleaned up R2 logo.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const moveCompany = async (index: number, dir: -1 | 1): Promise<void> => {
    if (!token) return;
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= companies.length) return;
    const reordered = [...companies];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, moved);
    const updated = reordered.map((c, i) => ({ ...c, priority_rank: (i + 1) * 10 }));
    setCompanies(updated);
    setSaving(true);
    try {
      await adminSaveRankings(token, {
        companies: updated.map((c) => ({ id: c.id, priority_rank: c.priority_rank })),
      });
      setMessage("Company priority rankings saved & Redis cache invalidated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ranking save failed.");
    } finally {
      setSaving(false);
    }
  };

  const updateProductRankLocal = (id: string, patch: Partial<AdminRankProduct>): void => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const saveProductRanking = async (p: AdminRankProduct): Promise<void> => {
    if (!token) return;
    setSaving(true);
    setError("");
    try {
      await adminSaveRankings(token, {
        products: [
          {
            id: p.id,
            priority_rank: p.priority_rank,
            company_id: p.company_id,
            target_pet_types: p.target_pet_types,
            target_life_stages: p.target_life_stages,
            health_tags: p.health_tags,
            feeding_kcal_per_100g: p.feeding_kcal_per_100g,
            feeding_notes: p.feeding_notes,
          },
        ],
      });
      setMessage(`Saved ranking for "${p.name}" & invalidated Redis cache.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save product ranking.");
    } finally {
      setSaving(false);
    }
  };

  const moveProductInCompany = async (list: AdminRankProduct[], index: number, dir: -1 | 1): Promise<void> => {
    if (!token) return;
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, moved);
    const ranked = reordered.map((item, i) => ({ ...item, priority_rank: (i + 1) * 10 }));
    const rankMap = new Map(ranked.map((r) => [r.id, r.priority_rank]));
    setProducts((prev) =>
      prev.map((p) => (rankMap.has(p.id) ? { ...p, priority_rank: rankMap.get(p.id)! } : p)),
    );
    setSaving(true);
    try {
      await adminSaveRankings(token, {
        products: ranked.map((r) => ({ id: r.id, priority_rank: r.priority_rank })),
      });
      setMessage("Product priority order saved & live homepage cache updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reorder failed.");
    } finally {
      setSaving(false);
    }
  };

  const previewRankedProducts = useMemo(() => {
    const companyRankMap = new Map(companies.map((c) => [c.id, c.priority_rank]));
    const score = (p: AdminRankProduct) => {
      const petMatch = (p.target_pet_types ?? []).includes(previewPet) ? 1 : 0;
      const stages = p.target_life_stages ?? [];
      const stageMatch = stages.includes(previewStage) || stages.includes("all") ? 1 : 0;
      const concernMatch =
        previewConcern && (p.health_tags ?? []).includes(previewConcern) ? 1 : 0;
      const coRank = p.company_id ? (companyRankMap.get(p.company_id) ?? 100) : 100;
      return { petMatch, stageMatch, concernMatch, coRank, pRank: p.priority_rank ?? 100 };
    };
    return [...products]
      .filter((p) => p.is_active)
      .sort((a, b) => {
        const sa = score(a);
        const sb = score(b);
        if (sa.petMatch !== sb.petMatch) return sb.petMatch - sa.petMatch;
        if (sa.stageMatch !== sb.stageMatch) return sb.stageMatch - sa.stageMatch;
        if (sa.concernMatch !== sb.concernMatch) return sb.concernMatch - sa.concernMatch;
        if (sa.coRank !== sb.coRank) return sa.coRank - sb.coRank;
        return sa.pRank - sb.pRank;
      })
      .slice(0, 8);
  }, [companies, previewConcern, previewPet, previewStage, products]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies
      .filter((c) => {
        if (statusFilter === "ACTIVE" && !c.is_active) return false;
        if (statusFilter === "HIDDEN" && c.is_active) return false;
        if (statusFilter === "FEATURED" && !c.is_featured) return false;
        if (petFilter !== "ALL" && !(c.supported_pet_types ?? []).includes(petFilter as PetSpecies)) {
          return false;
        }
        if (!q) return true;
        return c.name.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "name_asc") return a.name.localeCompare(b.name);
        if (sortBy === "products_desc") {
          const countA = products.filter((p) => p.company_id === a.id).length;
          const countB = products.filter((p) => p.company_id === b.id).length;
          return countB - countA;
        }
        return a.priority_rank - b.priority_rank;
      });
  }, [companies, petFilter, products, search, sortBy, statusFilter]);

  const hasCompanyFilters =
    Boolean(search.trim()) || statusFilter !== "ALL" || petFilter !== "ALL" || sortBy !== "priority";

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <Sidebar title="Admin Panel" subtitle="Companies & Rankings" links={adminLinks} />
        <main className="flex-1 min-w-0 p-4 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-ink">Companies &amp; Priority Rankings</h1>
              <p className="text-xs text-muted">
                Lower rank number = shown higher on homepage &amp; personalized pet feeds. Changes invalidate Redis immediately.
              </p>
            </div>
            <button type="button" onClick={openNewCompany} className="btn-primary px-4 py-2 text-xs font-extrabold">
              + Add Company
            </button>
          </div>

          <AdminFilterBar
            searchValue={search}
            searchPlaceholder="Search companies…"
            onSearchChange={setSearch}
            filters={[
              {
                id: "status",
                label: "Status",
                value: statusFilter,
                onChange: setStatusFilter,
                options: [
                  { value: "ALL", label: "All Statuses" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "HIDDEN", label: "Hidden" },
                  { value: "FEATURED", label: "Featured" },
                ],
              },
              {
                id: "pet",
                label: "Pet Type",
                value: petFilter,
                onChange: setPetFilter,
                options: [
                  { value: "ALL", label: "All Pets" },
                  ...PET_SPECIES_OPTIONS.map((o) => ({ value: o.value, label: `${o.emoji} ${o.label}` })),
                ],
              },
            ]}
            sortValue={sortBy}
            onSortChange={setSortBy}
            sortOptions={[
              { value: "priority", label: "Priority Rank" },
              { value: "name_asc", label: "Name (A → Z)" },
              { value: "products_desc", label: "Most Products" },
            ]}
            shownCount={filteredCompanies.length}
            totalCount={companies.length}
            hasActiveFilters={hasCompanyFilters}
            onClear={() => {
              setSearch("");
              setStatusFilter("ALL");
              setPetFilter("ALL");
              setSortBy("priority");
            }}
          />

          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{error}</div>}
          {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">{message}</div>}

          {/* Preview Ranking Simulator */}
          <div className="card p-4 space-y-3 bg-gradient-to-r from-brand-50/70 to-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-ink">🎯 Preview Ranking as Pet Profile</p>
              <div className="flex flex-wrap gap-2">
                <select value={previewPet} onChange={(e) => setPreviewPet(e.target.value as PetSpecies)} className="input bg-white py-1.5 text-xs">
                  {PET_SPECIES_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.emoji} {o.label}</option>
                  ))}
                </select>
                <select value={previewStage} onChange={(e) => setPreviewStage(e.target.value as PetLifeStage)} className="input bg-white py-1.5 text-xs">
                  <option value="puppy_kitten">Puppy / Kitten</option>
                  <option value="adult">Adult</option>
                  <option value="senior">Senior</option>
                </select>
                <select value={previewConcern} onChange={(e) => setPreviewConcern(e.target.value)} className="input bg-white py-1.5 text-xs">
                  <option value="">Any concern</option>
                  {HEALTH_CONCERN_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {previewRankedProducts.map((p, idx) => (
                <div key={p.id} className="flex w-44 shrink-0 flex-col rounded-xl border border-gray-200 bg-white p-2.5">
                  <span className="text-[10px] font-extrabold text-brand-700">#{idx + 1} · Rank {p.priority_rank}</span>
                  <p className="mt-0.5 truncate text-xs font-bold text-ink">{p.name}</p>
                  <p className="truncate text-[10px] text-muted">{p.brand}</p>
                </div>
              ))}
            </div>
          </div>

          {loading ? (
            <Loader label="Loading companies & rankings…" />
          ) : (
            <div className="space-y-3">
              {filteredCompanies.map((co, idx) => {
                const companyProducts = products
                  .filter((p) => p.company_id === co.id)
                  .sort((a, b) => a.priority_rank - b.priority_rank);
                const isExpanded = expandedCompanyId === co.id;

                return (
                  <div key={co.id} className="card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <button
                        type="button"
                        onClick={() => setExpandedCompanyId(isExpanded ? null : co.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        {co.logo_url ? (
                          <img src={co.logo_url} alt={co.name} className="h-11 w-11 shrink-0 rounded-xl border border-gray-100 bg-gray-50 object-contain p-1" />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-sm font-extrabold text-brand-800">
                            {co.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-extrabold text-ink">{co.name}</p>
                            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                              Rank #{co.priority_rank}
                            </span>
                            {co.is_featured && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Featured</span>
                            )}
                            {!co.is_active && (
                              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold text-gray-700">Hidden</span>
                            )}
                          </div>
                          <p className="text-xs text-muted">
                            {companyProducts.length} products · {(co.supported_pet_types ?? []).join(", ")}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button type="button" disabled={saving || idx === 0} onClick={() => void moveCompany(idx, -1)} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-bold hover:bg-gray-50 disabled:opacity-40">↑</button>
                        <button type="button" disabled={saving || idx === companies.length - 1} onClick={() => void moveCompany(idx, 1)} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-bold hover:bg-gray-50 disabled:opacity-40">↓</button>
                        <button type="button" onClick={() => openEditCompany(co)} className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-bold text-brand-800">Edit</button>
                        <button type="button" onClick={() => void handleDeleteCompany(co)} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50">Delete</button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-gray-100 bg-gray-50/50 p-4 space-y-2">
                        {companyProducts.length === 0 ? (
                          <p className="text-xs text-muted">No products linked to this company yet.</p>
                        ) : (
                          companyProducts.map((p, pIdx) => (
                            <div key={p.id} className="grid gap-2 rounded-xl border border-gray-200 bg-white p-3 lg:grid-cols-[1.5fr_90px_1fr_1fr_auto] lg:items-center">
                              <div className="flex min-w-0 items-center gap-2.5">
                                {p.images?.[0] && (
                                  <img src={p.images[0]} alt={p.name} className="h-10 w-10 rounded-lg border border-gray-100 object-contain p-0.5" />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-ink">{p.name}</p>
                                  <p className="text-[11px] text-muted">{formatInr(p.price_inr)} · Qty {p.stock_quantity}</p>
                                </div>
                              </div>
                              <label className="flex items-center gap-1 text-[11px] font-bold text-muted">
                                Rank
                                <input
                                  type="number"
                                  value={p.priority_rank}
                                  onChange={(e) => updateProductRankLocal(p.id, { priority_rank: Number(e.target.value) })}
                                  className="input w-16 py-1 text-xs font-bold"
                                />
                              </label>
                              <div className="flex flex-wrap gap-1">
                                {PET_SPECIES_OPTIONS.map((sp) => {
                                  const active = (p.target_pet_types ?? []).includes(sp.value);
                                  return (
                                    <button
                                      key={sp.value}
                                      type="button"
                                      onClick={() => {
                                        const curr = p.target_pet_types ?? [];
                                        updateProductRankLocal(p.id, {
                                          target_pet_types: active ? curr.filter((x) => x !== sp.value) : [...curr, sp.value],
                                        });
                                      }}
                                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                        active ? "border-brand-400 bg-brand-50 text-brand-800" : "border-gray-200 text-muted"
                                      }`}
                                    >
                                      {sp.emoji}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {HEALTH_CONCERN_OPTIONS.slice(0, 5).map((tag) => {
                                  const active = (p.health_tags ?? []).includes(tag.value);
                                  return (
                                    <button
                                      key={tag.value}
                                      type="button"
                                      onClick={() => {
                                        const curr = p.health_tags ?? [];
                                        updateProductRankLocal(p.id, {
                                          health_tags: active ? curr.filter((x) => x !== tag.value) : [...curr, tag.value],
                                        });
                                      }}
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                        active ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "border-gray-200 text-muted"
                                      }`}
                                    >
                                      {tag.value.replace("_", " ")}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex items-center gap-1">
                                <button type="button" disabled={pIdx === 0} onClick={() => void moveProductInCompany(companyProducts, pIdx, -1)} className="rounded-lg border border-gray-200 px-2 py-1 text-xs font-bold disabled:opacity-40">↑</button>
                                <button type="button" disabled={pIdx === companyProducts.length - 1} onClick={() => void moveProductInCompany(companyProducts, pIdx, 1)} className="rounded-lg border border-gray-200 px-2 py-1 text-xs font-bold disabled:opacity-40">↓</button>
                                <button type="button" onClick={() => void saveProductRanking(p)} className="btn-primary px-2.5 py-1 text-[11px]">Save</button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Add / Edit Company Modal */}
          {showCompanyForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
              <form onSubmit={(e) => void handleSaveCompany(e)} className="card w-full max-w-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-ink">
                    {editingCompany ? `Edit ${editingCompany.name}` : "Add Company / Brand"}
                  </h2>
                  <button type="button" onClick={() => setShowCompanyForm(false)} className="text-xs font-bold text-muted hover:text-ink">✕</button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-bold text-ink">Company Name *</span>
                    <input value={cName} onChange={(e) => setCName(e.target.value)} required className="input w-full bg-white text-sm" />
                  </label>

                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-bold text-ink">Description</span>
                    <input value={cDesc} onChange={(e) => setCDesc(e.target.value)} className="input w-full bg-white text-sm" />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-ink">Priority Rank (lower = higher)</span>
                    <input type="number" value={cRank} onChange={(e) => setCRank(e.target.value)} className="input w-full bg-white text-sm" />
                  </label>

                  <div className="space-y-1">
                    <span className="text-xs font-bold text-ink">Logo (R2 WebP)</span>
                    <div className="flex items-center gap-2">
                      {cLogoUrl && <img src={cLogoUrl} alt="" className="h-9 w-9 rounded-lg border object-contain" />}
                      <input type="file" accept="image/*" onChange={(e) => void handleLogoUpload(e.target.files?.[0] ?? null)} className="text-xs" />
                    </div>
                    {uploadingLogo && <p className="text-[11px] text-brand-700">Compressing &amp; uploading to R2…</p>}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-ink">Supported Pet Types</span>
                  <div className="flex flex-wrap gap-1.5">
                    {PET_SPECIES_OPTIONS.map((sp) => {
                      const active = cPetTypes.includes(sp.value);
                      return (
                        <button
                          key={sp.value}
                          type="button"
                          onClick={() =>
                            setCPetTypes((prev) =>
                              active ? prev.filter((x) => x !== sp.value) : [...prev, sp.value],
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                            active ? "border-brand-400 bg-brand-100 text-brand-900" : "border-gray-200 text-muted"
                          }`}
                        >
                          {sp.emoji} {sp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-bold">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={cFeatured} onChange={(e) => setCFeatured(e.target.checked)} /> Featured
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={cActive} onChange={(e) => setCActive(e.target.checked)} /> Active
                  </label>
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowCompanyForm(false)} className="btn-secondary px-4 py-2 text-xs">Cancel</button>
                  <button type="submit" disabled={saving || uploadingLogo} className="btn-primary px-4 py-2 text-xs font-extrabold">
                    {saving ? "Saving…" : "Save Company"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </PageTransition>
  );
}
