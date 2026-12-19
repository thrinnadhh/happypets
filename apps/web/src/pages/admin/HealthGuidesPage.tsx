import { FormEvent, useEffect, useMemo, useState } from "react";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import {
  adminDeleteCareDocument,
  adminDeleteHealthGuide,
  adminFetchCareDocuments,
  adminFetchHealthGuides,
  adminSaveHealthGuide,
  adminUpdateCareDocument,
} from "@/lib/careHub";
import { adminLinks } from "@/pages/admin/navigation";
import {
  HEALTH_CONCERN_OPTIONS,
  PET_SPECIES_OPTIONS,
  type CareDocument,
  type HealthGuideSymptom,
  type PetHealthGuide,
  type PetSpecies,
} from "@/types";

export function AdminHealthGuidesPage(): JSX.Element {
  const { token } = useAuth();
  const [guides, setGuides] = useState<PetHealthGuide[]>([]);
  const [careDocs, setCareDocs] = useState<CareDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState<PetHealthGuide["category"]>("fever");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterPet, setFilterPet] = useState("ALL");
  const [filterSeverity, setFilterSeverity] = useState("ALL");
  const [sortBy, setSortBy] = useState("priority");
  const [petTypes, setPetTypes] = useState<PetSpecies[]>(["dog", "cat"]);
  const [baseline, setBaseline] = useState("");
  const [stepsText, setStepsText] = useState("");
  const [tipsText, setTipsText] = useState("");
  const [vetFlagsText, setVetFlagsText] = useState("");
  const [symptoms, setSymptoms] = useState<HealthGuideSymptom[]>([]);
  const [recTags, setRecTags] = useState<string[]>([]);
  const [priority, setPriority] = useState("100");
  const [message, setMessage] = useState("");

  const load = async (): Promise<void> => {
    setLoading(true);
    const [g, docs] = await Promise.all([
      adminFetchHealthGuides(),
      token ? adminFetchCareDocuments(token).catch(() => []) : Promise.resolve([]),
    ]);
    setGuides(g);
    setCareDocs(docs);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [token]);

  const openEdit = (g?: PetHealthGuide): void => {
    setEditingId(g?.id);
    setTitle(g?.title ?? "");
    setSlug(g?.slug ?? "");
    setCategory(g?.category ?? "other");
    setPetTypes(g?.pet_types ?? ["dog", "cat"]);
    setBaseline(g?.normal_baseline ?? "");
    setStepsText((g?.how_to_check_steps ?? []).join("\n"));
    setTipsText((g?.home_care_tips ?? []).join("\n"));
    setVetFlagsText((g?.when_to_visit_vet ?? []).join("\n"));
    setSymptoms(g?.symptom_checklist ?? []);
    setRecTags(g?.recommended_health_tags ?? []);
    setPriority(String(g?.priority_rank ?? 100));
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!token || !title.trim()) return;
    await adminSaveHealthGuide(token, {
      id: editingId,
      title: title.trim(),
      slug: (slug || title).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      category,
      pet_types: petTypes,
      severity_default: "monitor",
      normal_baseline: baseline || null,
      how_to_check_steps: stepsText.split("\n").map((s) => s.trim()).filter(Boolean),
      symptom_checklist: symptoms,
      home_care_tips: tipsText.split("\n").map((s) => s.trim()).filter(Boolean),
      when_to_visit_vet: vetFlagsText.split("\n").map((s) => s.trim()).filter(Boolean),
      recommended_health_tags: recTags,
      priority_rank: Number(priority) || 100,
      is_active: true,
    });
    setShowForm(false);
    setMessage("Health guide saved & Care Hub Redis cache invalidated.");
    await load();
  };

  const filteredGuides = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return guides
      .filter((g) => {
        if (filterCategory !== "ALL" && g.category !== filterCategory) return false;
        if (filterPet !== "ALL" && !(g.pet_types ?? []).includes(filterPet as PetSpecies)) return false;
        if (filterSeverity !== "ALL" && g.severity_default !== filterSeverity) return false;
        if (!q) return true;
        return `${g.title} ${g.category} ${g.normal_baseline ?? ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "title_asc") return a.title.localeCompare(b.title);
        return a.priority_rank - b.priority_rank;
      });
  }, [filterCategory, filterPet, filterSearch, filterSeverity, guides, sortBy]);

  const hasHealthFilters =
    Boolean(filterSearch.trim()) ||
    filterCategory !== "ALL" ||
    filterPet !== "ALL" ||
    filterSeverity !== "ALL" ||
    sortBy !== "priority";

  return (
    <PageTransition className="min-h-screen bg-page">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <Sidebar title="Admin Panel" subtitle="Health Checker Guides" links={adminLinks} />
        <main className="flex-1 min-w-0 p-4 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-ink">Pet Health Checker Guides</h1>
              <p className="text-xs text-muted">Edit fever baselines, tick check steps, red-flag symptoms &amp; vet alerts.</p>
            </div>
            <button type="button" onClick={() => openEdit()} className="btn-primary px-4 py-2 text-xs font-extrabold">+ Add Guide</button>
          </div>

          {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">{message}</div>}

          {loading ? (
            <Loader label="Loading health guides…" />
          ) : (
            <>
              <AdminFilterBar
                searchValue={filterSearch}
                searchPlaceholder="Search health guides…"
                onSearchChange={setFilterSearch}
                filters={[
                  {
                    id: "category",
                    label: "Category",
                    value: filterCategory,
                    onChange: setFilterCategory,
                    options: [
                      { value: "ALL", label: "All Categories" },
                      { value: "fever", label: "Fever" },
                      { value: "ticks_fleas", label: "Ticks & Fleas" },
                      { value: "digestive", label: "Digestive" },
                      { value: "skin_coat", label: "Skin & Coat" },
                      { value: "ears_eyes", label: "Ears & Eyes" },
                      { value: "dehydration", label: "Dehydration" },
                      { value: "dental", label: "Dental" },
                      { value: "other", label: "Other" },
                    ],
                  },
                  {
                    id: "pet",
                    label: "Pet Type",
                    value: filterPet,
                    onChange: setFilterPet,
                    options: [
                      { value: "ALL", label: "All Pets" },
                      ...PET_SPECIES_OPTIONS.map((o) => ({ value: o.value, label: `${o.emoji} ${o.label}` })),
                    ],
                  },
                  {
                    id: "severity",
                    label: "Severity",
                    value: filterSeverity,
                    onChange: setFilterSeverity,
                    options: [
                      { value: "ALL", label: "All Severities" },
                      { value: "monitor", label: "Monitor" },
                      { value: "vet_soon", label: "Vet Soon" },
                      { value: "urgent_vet", label: "Urgent Vet" },
                    ],
                  },
                ]}
                sortValue={sortBy}
                onSortChange={setSortBy}
                sortOptions={[
                  { value: "priority", label: "Priority Rank" },
                  { value: "title_asc", label: "Title (A → Z)" },
                ]}
                shownCount={filteredGuides.length}
                totalCount={guides.length}
                hasActiveFilters={hasHealthFilters}
                onClear={() => {
                  setFilterSearch("");
                  setFilterCategory("ALL");
                  setFilterPet("ALL");
                  setFilterSeverity("ALL");
                  setSortBy("priority");
                }}
              />
              <div className="grid gap-3 md:grid-cols-2">
                {filteredGuides.map((g) => (
                  <div key={g.id} className="card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-ink">{g.title}</p>
                        <p className="text-[11px] text-muted">
                          Rank #{g.priority_rank} · {g.category} · {(g.pet_types ?? []).join(", ")}
                        </p>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button type="button" onClick={() => openEdit(g)} className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800">Edit</button>
                        <button type="button" onClick={() => token && void adminDeleteHealthGuide(token, g.id).then(load)} className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-700">Delete</button>
                      </div>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted">{g.normal_baseline}</p>
                    <p className="text-[11px] font-semibold text-ink">
                      {g.how_to_check_steps?.length ?? 0} check steps · {g.symptom_checklist?.length ?? 0} symptoms ({(g.symptom_checklist ?? []).filter((s) => s.is_red_flag).length} red flags)
                    </p>
                  </div>
                ))}
              </div>

              {/* Submitted Care PDFs & Written Guides Moderation */}
              <div className="card p-4 space-y-3">
                <div>
                  <h2 className="text-base font-extrabold text-ink">
                    📄 Submitted Care PDFs &amp; Written Guides ({careDocs.length})
                  </h2>
                  <p className="text-xs text-muted">
                    Every submission below passed WhatsApp OTP verification and accepted the Privacy Policy &amp; Responsibility declaration.
                  </p>
                </div>
                {careDocs.length === 0 ? (
                  <p className="text-xs text-muted">No care PDFs or written guides submitted yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {careDocs.map((doc) => (
                      <div key={doc.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-white border border-gray-200 px-2 py-0.5 text-[10px] font-bold uppercase text-ink">
                              {doc.doc_type}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                doc.status === "published"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : doc.status === "rejected"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {doc.status}
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700">
                              ✓ WhatsApp: {doc.verified_whatsapp_phone || "—"}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-ink">{doc.title}</p>
                          <p className="text-[11px] text-muted">
                            Author: {doc.author_name} · Consent {doc.consent_version || "v1.0"} accepted
                          </p>
                          {doc.doc_type === "pdf" && doc.pdf_url && (
                            <a href={doc.pdf_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand-700 hover:underline">
                              Inspect PDF in R2 ↗
                            </a>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          {doc.status !== "published" && (
                            <button
                              type="button"
                              onClick={() => token && void adminUpdateCareDocument(token, doc.id, { status: "published" }).then(load)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white"
                            >
                              Publish
                            </button>
                          )}
                          {doc.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={() => token && void adminUpdateCareDocument(token, doc.id, { status: "rejected" }).then(load)}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900"
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => token && void adminDeleteCareDocument(token, doc.id).then(load)}
                            className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {showForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
              <form onSubmit={(e) => void handleSave(e)} className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 space-y-3">
                <h2 className="text-lg font-extrabold text-ink">{editingId ? "Edit Health Guide" : "Add Health Guide"}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Guide Title" className="input bg-white text-sm" required />
                  <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="slug (e.g. fever-check)" className="input bg-white text-sm" />
                  <select value={category} onChange={(e) => setCategory(e.target.value as PetHealthGuide["category"])} className="input bg-white text-sm">
                    {["fever", "ticks_fleas", "digestive", "skin_coat", "ears_eyes", "dehydration", "dental", "other"].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input type="number" value={priority} onChange={(e) => setPriority(e.target.value)} placeholder="Priority rank" className="input bg-white text-sm" />
                  <input value={baseline} onChange={(e) => setBaseline(e.target.value)} placeholder="Normal baseline (e.g. 101°F–102.5°F)" className="input bg-white text-sm sm:col-span-2" />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PET_SPECIES_OPTIONS.map((sp) => {
                    const active = petTypes.includes(sp.value);
                    return (
                      <button key={sp.value} type="button" onClick={() => setPetTypes((prev) => active ? prev.filter((x) => x !== sp.value) : [...prev, sp.value])} className={`rounded-full border px-2.5 py-1 text-xs font-bold ${active ? "border-brand-400 bg-brand-100 text-brand-900" : "border-gray-200 text-muted"}`}>
                        {sp.emoji} {sp.label}
                      </button>
                    );
                  })}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold">How to Check Steps (one per line)</span>
                  <textarea value={stepsText} onChange={(e) => setStepsText(e.target.value)} rows={3} className="input w-full bg-white text-xs" />
                </label>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Symptom Checklist</span>
                    <button
                      type="button"
                      onClick={() => setSymptoms((prev) => [...prev, { id: `sym_${Date.now()}`, label: "", weight: 2, is_red_flag: false }])}
                      className="text-xs font-bold text-brand-700 hover:underline"
                    >
                      + Add Symptom
                    </button>
                  </div>
                  {symptoms.map((sym, idx) => (
                    <div key={sym.id} className="flex flex-wrap items-center gap-2">
                      <input
                        value={sym.label}
                        onChange={(e) => setSymptoms((prev) => prev.map((s, i) => i === idx ? { ...s, label: e.target.value } : s))}
                        placeholder="Symptom label"
                        className="input flex-1 bg-white py-1 text-xs"
                      />
                      <label className="flex items-center gap-1 text-[11px] font-bold text-rose-700">
                        <input
                          type="checkbox"
                          checked={sym.is_red_flag}
                          onChange={(e) => setSymptoms((prev) => prev.map((s, i) => i === idx ? { ...s, is_red_flag: e.target.checked } : s))}
                        />
                        Red flag
                      </label>
                      <button type="button" onClick={() => setSymptoms((prev) => prev.filter((_, i) => i !== idx))} className="text-xs text-rose-600">✕</button>
                    </div>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold">Safe Home Care Tips (one per line)</span>
                  <textarea value={tipsText} onChange={(e) => setTipsText(e.target.value)} rows={3} className="input w-full bg-white text-xs" />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold">When to Visit Vet Immediately (one per line)</span>
                  <textarea value={vetFlagsText} onChange={(e) => setVetFlagsText(e.target.value)} rows={3} className="input w-full bg-white text-xs" />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {HEALTH_CONCERN_OPTIONS.map((t) => {
                    const active = recTags.includes(t.value);
                    return (
                      <button key={t.value} type="button" onClick={() => setRecTags((prev) => active ? prev.filter((x) => x !== t.value) : [...prev, t.value])} className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${active ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "border-gray-200 text-muted"}`}>
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowForm(false)} className="btn-secondary px-4 py-2 text-xs">Cancel</button>
                  <button type="submit" className="btn-primary px-4 py-2 text-xs font-extrabold">Save Guide</button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </PageTransition>
  );
}
