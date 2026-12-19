import { FormEvent, useEffect, useMemo, useState } from "react";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import {
  adminDeleteFeedingGuideline,
  adminFetchAllCompanies,
  adminFetchFeedingGuidelines,
  adminSaveFeedingGuideline,
} from "@/lib/careHub";
import { adminLinks } from "@/pages/admin/navigation";
import { PET_SPECIES_OPTIONS, type Company, type FeedingGuideline, type PetLifeStage, type PetSpecies } from "@/types";

export function AdminFeedingGuidelinesPage(): JSX.Element {
  const { token } = useAuth();
  const [rows, setRows] = useState<FeedingGuideline[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [filterPet, setFilterPet] = useState<string>("all");
  const [filterStage, setFilterStage] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("priority");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [petType, setPetType] = useState<PetSpecies>("dog");
  const [lifeStage, setLifeStage] = useState<PetLifeStage | "all">("adult");
  const [companyId, setCompanyId] = useState("");
  const [minW, setMinW] = useState("5");
  const [maxW, setMaxW] = useState("12");
  const [minG, setMinG] = useState("100");
  const [maxG, setMaxG] = useState("180");
  const [meals, setMeals] = useState("2");
  const [hydration, setHydration] = useState("");
  const [notes, setNotes] = useState("");
  const [rank, setRank] = useState("100");
  const [message, setMessage] = useState("");

  const load = async (): Promise<void> => {
    setLoading(true);
    const [g, c] = await Promise.all([adminFetchFeedingGuidelines(), adminFetchAllCompanies()]);
    setRows(g);
    setCompanies(c);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const openEdit = (r?: FeedingGuideline): void => {
    setEditingId(r?.id);
    setPetType(r?.pet_type ?? "dog");
    setLifeStage(r?.life_stage ?? "adult");
    setCompanyId(r?.company_id ?? "");
    setMinW(String(r?.min_weight_kg ?? 5));
    setMaxW(String(r?.max_weight_kg ?? 12));
    setMinG(String(r?.daily_grams_min ?? 100));
    setMaxG(String(r?.daily_grams_max ?? 180));
    setMeals(String(r?.meals_per_day ?? 2));
    setHydration(r?.hydration_ml_hint ?? "");
    setNotes(r?.notes ?? "");
    setRank(String(r?.priority_rank ?? 100));
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!token) return;
    await adminSaveFeedingGuideline(token, {
      id: editingId,
      pet_type: petType,
      life_stage: lifeStage,
      company_id: companyId || null,
      product_id: null,
      min_weight_kg: Number(minW),
      max_weight_kg: Number(maxW),
      daily_grams_min: Number(minG),
      daily_grams_max: Number(maxG),
      meals_per_day: Number(meals),
      hydration_ml_hint: hydration || null,
      notes: notes || null,
      priority_rank: Number(rank),
      is_active: true,
    });
    setShowForm(false);
    setMessage("Feeding guideline saved & Care Hub cache invalidated.");
    await load();
  };

  const visible = useMemo(
    () =>
      rows
        .filter((r) => {
          if (filterPet !== "all" && r.pet_type !== filterPet) return false;
          if (filterStage !== "all" && r.life_stage !== filterStage) return false;
          if (filterStatus === "active" && !r.is_active) return false;
          if (filterStatus === "inactive" && r.is_active) return false;
          return true;
        })
        .sort((a, b) => {
          if (sortBy === "weight_asc") return a.min_weight_kg - b.min_weight_kg;
          if (sortBy === "weight_desc") return b.max_weight_kg - a.max_weight_kg;
          return a.priority_rank - b.priority_rank;
        }),
    [filterPet, filterStage, filterStatus, rows, sortBy],
  );
  const hasGuideFilters =
    filterPet !== "all" || filterStage !== "all" || filterStatus !== "all" || sortBy !== "priority";

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <Sidebar title="Admin Panel" subtitle="Feeding Guidelines" links={adminLinks} />
        <main className="flex-1 min-w-0 p-4 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-ink">Feeding Guidelines</h1>
              <p className="text-xs text-muted">Manage weight bands, daily grams, meals/day &amp; hydration hints.</p>
            </div>
            <button type="button" onClick={() => openEdit()} className="btn-primary px-4 py-2 text-xs font-extrabold">+ Add Rule</button>
          </div>

          <AdminFilterBar
            filters={[
              {
                id: "pet",
                label: "Pet Type",
                value: filterPet,
                onChange: setFilterPet,
                options: [
                  { value: "all", label: "All Pets" },
                  ...PET_SPECIES_OPTIONS.map((o) => ({ value: o.value, label: `${o.emoji} ${o.label}` })),
                ],
              },
              {
                id: "stage",
                label: "Life Stage",
                value: filterStage,
                onChange: setFilterStage,
                options: [
                  { value: "all", label: "All Stages" },
                  { value: "puppy_kitten", label: "Puppy / Kitten" },
                  { value: "adult", label: "Adult" },
                  { value: "senior", label: "Senior" },
                ],
              },
              {
                id: "status",
                label: "Status",
                value: filterStatus,
                onChange: setFilterStatus,
                options: [
                  { value: "all", label: "All Statuses" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ],
              },
            ]}
            sortValue={sortBy}
            onSortChange={setSortBy}
            sortOptions={[
              { value: "priority", label: "Priority Rank" },
              { value: "weight_asc", label: "Weight: Min → Max" },
              { value: "weight_desc", label: "Weight: Max → Min" },
            ]}
            shownCount={visible.length}
            totalCount={rows.length}
            hasActiveFilters={hasGuideFilters}
            onClear={() => {
              setFilterPet("all");
              setFilterStage("all");
              setFilterStatus("all");
              setSortBy("priority");
            }}
          />

          {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">{message}</div>}

          {loading ? (
            <Loader label="Loading feeding guidelines…" />
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-extrabold uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3">Pet / Stage</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Weight Band</th>
                    <th className="px-4 py-3">Daily Grams</th>
                    <th className="px-4 py-3">Meals</th>
                    <th className="px-4 py-3">Hydration</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visible.map((r) => (
                    <tr key={r.id} className="hover:bg-brand-50/30">
                      <td className="px-4 py-3 font-bold text-ink capitalize">{r.pet_type} · {r.life_stage.replace("_", "/")}</td>
                      <td className="px-4 py-3 text-muted">{r.company?.name ?? "All (Baseline)"}</td>
                      <td className="px-4 py-3">{r.min_weight_kg}–{r.max_weight_kg} kg</td>
                      <td className="px-4 py-3 font-extrabold text-brand-700">{r.daily_grams_min}–{r.daily_grams_max} g</td>
                      <td className="px-4 py-3">{r.meals_per_day}/day</td>
                      <td className="px-4 py-3 max-w-[200px] truncate text-muted">{r.hydration_ml_hint || "—"}</td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button type="button" onClick={() => openEdit(r)} className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 font-bold text-brand-800">Edit</button>
                        <button type="button" onClick={() => token && void adminDeleteFeedingGuideline(token, r.id).then(load)} className="rounded-lg border border-rose-200 px-2.5 py-1 font-bold text-rose-700">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {showForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
              <form onSubmit={(e) => void handleSave(e)} className="card w-full max-w-lg p-5 space-y-3">
                <h2 className="text-lg font-extrabold text-ink">{editingId ? "Edit Feeding Rule" : "Add Feeding Rule"}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select value={petType} onChange={(e) => setPetType(e.target.value as PetSpecies)} className="input bg-white text-sm">
                    {PET_SPECIES_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <select value={lifeStage} onChange={(e) => setLifeStage(e.target.value as PetLifeStage | "all")} className="input bg-white text-sm">
                    <option value="puppy_kitten">Puppy / Kitten</option>
                    <option value="adult">Adult</option>
                    <option value="senior">Senior</option>
                    <option value="all">All Stages</option>
                  </select>
                  <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="input bg-white text-sm sm:col-span-2">
                    <option value="">All Companies (Species Baseline)</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input type="number" step="0.1" value={minW} onChange={(e) => setMinW(e.target.value)} placeholder="Min kg" className="input bg-white text-sm" required />
                  <input type="number" step="0.1" value={maxW} onChange={(e) => setMaxW(e.target.value)} placeholder="Max kg" className="input bg-white text-sm" required />
                  <input type="number" value={minG} onChange={(e) => setMinG(e.target.value)} placeholder="Min grams/day" className="input bg-white text-sm" required />
                  <input type="number" value={maxG} onChange={(e) => setMaxG(e.target.value)} placeholder="Max grams/day" className="input bg-white text-sm" required />
                  <input type="number" value={meals} onChange={(e) => setMeals(e.target.value)} placeholder="Meals/day" className="input bg-white text-sm" required />
                  <input type="number" value={rank} onChange={(e) => setRank(e.target.value)} placeholder="Priority rank" className="input bg-white text-sm" />
                  <input value={hydration} onChange={(e) => setHydration(e.target.value)} placeholder="Hydration hint (e.g. 500–800 ml/day)" className="input bg-white text-sm sm:col-span-2" />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nutrition notes" rows={2} className="input bg-white text-sm sm:col-span-2" />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowForm(false)} className="btn-secondary px-4 py-2 text-xs">Cancel</button>
                  <button type="submit" className="btn-primary px-4 py-2 text-xs font-extrabold">Save Rule</button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </PageTransition>
  );
}
