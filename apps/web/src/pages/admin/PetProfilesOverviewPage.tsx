import { useEffect, useMemo, useState } from "react";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { adminFetchPetProfilesOverview, type AdminPetProfilesOverview } from "@/lib/careHub";
import { adminLinks } from "@/pages/admin/navigation";
import { PET_SPECIES_OPTIONS } from "@/types";

export function AdminPetProfilesOverviewPage(): JSX.Element {
  const { token } = useAuth();
  const [data, setData] = useState<AdminPetProfilesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [concernFilter, setConcernFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("name_asc");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    adminFetchPetProfilesOverview(token)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load pet profiles."))
      .finally(() => setLoading(false));
  }, [token]);

  const concernOptions = useMemo(() => {
    const unique = new Set<string>();
    (data?.profiles ?? []).forEach((p) => (p.health_concerns ?? []).forEach((c) => unique.add(c)));
    return [
      { value: "ALL", label: "All Concerns" },
      ...Array.from(unique)
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ value: c, label: c })),
    ];
  }, [data?.profiles]);

  const filtered = useMemo(() => {
    const list = data?.profiles ?? [];
    const q = search.trim().toLowerCase();
    return list
      .filter((p) => {
        if (speciesFilter !== "ALL" && p.pet_type !== speciesFilter) return false;
        if (stageFilter !== "ALL" && p.life_stage !== stageFilter) return false;
        if (concernFilter !== "ALL" && !(p.health_concerns ?? []).includes(concernFilter)) return false;
        if (!q) return true;
        return [p.pet_name, p.pet_type, p.breed, ...(p.health_concerns ?? [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "weight_desc") return (Number(b.weight_kg ?? 0)) - (Number(a.weight_kg ?? 0));
        return (a.pet_name || "").localeCompare(b.pet_name || "");
      });
  }, [concernFilter, data?.profiles, search, sortBy, speciesFilter, stageFilter]);

  const hasPetFilters =
    Boolean(search.trim()) ||
    speciesFilter !== "ALL" ||
    stageFilter !== "ALL" ||
    concernFilter !== "ALL" ||
    sortBy !== "name_asc";

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <Sidebar title="Admin Panel" subtitle="Customer Pet Profiles" links={adminLinks} />
        <main className="flex-1 min-w-0 p-4 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-ink">Customer Pet Profiles</h1>
              <p className="text-xs text-muted">Understand what pets shoppers own so you can rank companies &amp; products accurately.</p>
            </div>
          </div>

          <AdminFilterBar
            searchValue={search}
            searchPlaceholder="Search name, breed, concern…"
            onSearchChange={setSearch}
            filters={[
              {
                id: "species",
                label: "Species",
                value: speciesFilter,
                onChange: setSpeciesFilter,
                options: [
                  { value: "ALL", label: "All Species" },
                  ...PET_SPECIES_OPTIONS.map((o) => ({ value: o.value, label: `${o.emoji} ${o.label}` })),
                ],
              },
              {
                id: "stage",
                label: "Life Stage",
                value: stageFilter,
                onChange: setStageFilter,
                options: [
                  { value: "ALL", label: "All Stages" },
                  { value: "puppy_kitten", label: "Puppy / Kitten" },
                  { value: "adult", label: "Adult" },
                  { value: "senior", label: "Senior" },
                ],
              },
              {
                id: "concern",
                label: "Health Concern",
                value: concernFilter,
                onChange: setConcernFilter,
                options: concernOptions,
              },
            ]}
            sortValue={sortBy}
            onSortChange={setSortBy}
            sortOptions={[
              { value: "name_asc", label: "Name (A → Z)" },
              { value: "weight_desc", label: "Weight (High → Low)" },
            ]}
            shownCount={filtered.length}
            totalCount={data?.profiles.length ?? 0}
            hasActiveFilters={hasPetFilters}
            onClear={() => {
              setSearch("");
              setSpeciesFilter("ALL");
              setStageFilter("ALL");
              setConcernFilter("ALL");
              setSortBy("name_asc");
            }}
          />

          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</div>}

          {loading ? (
            <Loader label="Loading pet insights…" />
          ) : data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="card p-4">
                  <p className="text-[11px] font-bold uppercase text-muted">Total Pets</p>
                  <p className="mt-1 text-2xl font-extrabold text-ink">{data.total}</p>
                </div>
                {PET_SPECIES_OPTIONS.map((sp) => (
                  <div key={sp.value} className="card p-4">
                    <p className="text-[11px] font-bold uppercase text-muted">{sp.emoji} {sp.label}</p>
                    <p className="mt-1 text-2xl font-extrabold text-brand-700">{data.byPetType[sp.value] ?? 0}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="card p-4">
                  <p className="text-xs font-extrabold uppercase text-ink">Top Breeds</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {data.topBreeds.length ? data.topBreeds.map((b) => (
                      <span key={b.name} className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
                        {b.name} ({b.count})
                      </span>
                    )) : <p className="text-xs text-muted">No breeds saved yet.</p>}
                  </div>
                </div>
                <div className="card p-4">
                  <p className="text-xs font-extrabold uppercase text-ink">Top Health Concerns</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {data.topConcerns.length ? data.topConcerns.map((c) => (
                      <span key={c.name} className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                        {c.name.replace("_", " ")} ({c.count})
                      </span>
                    )) : <p className="text-xs text-muted">No concerns selected yet.</p>}
                  </div>
                </div>
              </div>

              <div className="card overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-extrabold uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3">Pet</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Breed</th>
                      <th className="px-4 py-3">Stage</th>
                      <th className="px-4 py-3">Weight</th>
                      <th className="px-4 py-3">Health Focus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filtered.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-bold text-ink">{p.pet_name}</td>
                        <td className="px-4 py-3 capitalize">{p.pet_type}</td>
                        <td className="px-4 py-3 text-muted">{p.breed || "—"}</td>
                        <td className="px-4 py-3 capitalize">{p.life_stage.replace("_", "/")}</td>
                        <td className="px-4 py-3">{p.weight_kg ? `${p.weight_kg} kg` : "—"}</td>
                        <td className="px-4 py-3 text-muted">{(p.health_concerns ?? []).join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </main>
      </div>
    </PageTransition>
  );
}
