import { useEffect, useMemo, useState } from "react";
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
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    adminFetchPetProfilesOverview(token)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load pet profiles."))
      .finally(() => setLoading(false));
  }, [token]);

  const filtered = useMemo(() => {
    const list = data?.profiles ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) =>
      [p.pet_name, p.pet_type, p.breed, ...(p.health_concerns ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [data?.profiles, search]);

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
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, breed, concern…"
              className="input bg-white text-sm"
            />
          </div>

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
