import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useCatalog } from "@/contexts/CatalogContext";
import { usePetProfile } from "@/contexts/PetProfileContext";
import { fetchCareHub } from "@/lib/careHub";
import { calculateDiscountedPrice, formatInr } from "@/lib/commerce";
import { PET_SPECIES_OPTIONS, type PetHealthGuide, type PetSpecies } from "@/types";

type StatusLevel = "normal" | "monitor" | "urgent";

const NORMAL_TEMP_F: Record<PetSpecies, { min: number; max: number; urgentHigh: number; urgentLow: number }> = {
  dog: { min: 101.0, max: 102.5, urgentHigh: 103.5, urgentLow: 99.0 },
  cat: { min: 101.0, max: 102.5, urgentHigh: 103.5, urgentLow: 99.0 },
  rabbit: { min: 101.3, max: 104.0, urgentHigh: 104.5, urgentLow: 100.0 },
  hamster: { min: 98.5, max: 101.0, urgentHigh: 102.5, urgentLow: 96.5 },
  bird: { min: 104.0, max: 107.0, urgentHigh: 108.5, urgentLow: 102.0 },
};

const CATEGORY_EMOJI: Record<string, string> = {
  fever: "🌡️",
  ticks_fleas: "🪲",
  digestive: "🥣",
  skin_coat: "✨",
  ears_eyes: "👂",
  dehydration: "💧",
  dental: "🦷",
  other: "🩺",
};

export function PetHealthChecker(): JSX.Element {
  const { activePet } = usePetProfile();
  const { products } = useCatalog();
  const [petType, setPetType] = useState<PetSpecies>(activePet?.pet_type ?? "dog");
  const [guides, setGuides] = useState<PetHealthGuide[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("fever-check");
  const [checkedSymptoms, setCheckedSymptoms] = useState<Record<string, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [tempUnit, setTempUnit] = useState<"F" | "C">("F");
  const [tempInput, setTempInput] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activePet?.pet_type) setPetType(activePet.pet_type);
  }, [activePet?.pet_type]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCareHub(petType)
      .then((res) => {
        if (cancelled) return;
        const list = res.healthGuides ?? [];
        setGuides(list);
        if (list.length && !list.some((g) => g.slug === selectedSlug)) {
          setSelectedSlug(list[0].slug);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [petType]);

  const activeGuide = useMemo(
    () => guides.find((g) => g.slug === selectedSlug) ?? guides[0] ?? null,
    [guides, selectedSlug],
  );

  useEffect(() => {
    setCheckedSymptoms({});
    setCheckedSteps({});
  }, [activeGuide?.id]);

  const tempReadingF = useMemo(() => {
    const val = Number(tempInput);
    if (!tempInput.trim() || !Number.isFinite(val)) return null;
    return tempUnit === "F" ? val : (val * 9) / 5 + 32;
  }, [tempInput, tempUnit]);

  const assessment = useMemo((): { level: StatusLevel; title: string; summary: string } => {
    if (!activeGuide) {
      return { level: "normal", title: "Ready to Check", summary: "Select a guide to begin." };
    }
    const symptoms = activeGuide.symptom_checklist ?? [];
    const selected = symptoms.filter((s) => checkedSymptoms[s.id]);
    const hasRedFlag = selected.some((s) => s.is_red_flag);
    const totalWeight = selected.reduce((sum, s) => sum + (Number(s.weight) || 1), 0);

    let tempUrgent = false;
    let tempMonitor = false;
    if (activeGuide.category === "fever" && tempReadingF !== null) {
      const range = NORMAL_TEMP_F[petType];
      if (tempReadingF >= range.urgentHigh || tempReadingF < range.urgentLow) {
        tempUrgent = true;
      } else if (tempReadingF > range.max || tempReadingF < range.min) {
        tempMonitor = true;
      }
    }

    if (hasRedFlag || tempUrgent || totalWeight >= 6) {
      return {
        level: "urgent",
        title: "Urgent Vet Visit Recommended",
        summary:
          "One or more red-flag findings were detected. Please contact a licensed veterinarian right away and do not give human medications.",
      };
    }

    if (tempMonitor || totalWeight >= 2 || selected.length > 0) {
      return {
        level: "monitor",
        title: "Monitor Closely",
        summary:
          "Mild or early signs noted. Follow the safe home-care guidance below and consult a vet if symptoms persist past 24 hours or worsen.",
      };
    }

    return {
      level: "normal",
      title: "Looks Normal / No Warnings Selected",
      summary:
        "No concerning signs checked yet. Complete the step-by-step physical check below and watch your pet's energy, appetite, and water intake.",
    };
  }, [activeGuide, checkedSymptoms, petType, tempReadingF]);

  const supportiveProducts = useMemo(() => {
    if (!activeGuide || !products.length) return [];
    const tags = new Set((activeGuide.recommended_health_tags ?? []).map((t) => t.toLowerCase()));
    const scored = products
      .filter((p) => {
        const petTypes = p.targetPetTypes ?? [p.category.toLowerCase()];
        return petTypes.some((t) => t.includes(petType));
      })
      .map((p) => {
        const pTags = (p.healthTags ?? []).map((t) => t.toLowerCase());
        const matchCount = pTags.filter((t) => tags.has(t)).length;
        return { p, matchCount };
      })
      .filter((item) => item.matchCount > 0)
      .sort((a, b) => {
        if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
        return (a.p.priorityRank ?? 100) - (b.p.priorityRank ?? 100);
      });
    return scored.slice(0, 3).map((x) => x.p);
  }, [activeGuide, petType, products]);

  const range = NORMAL_TEMP_F[petType];

  return (
    <div className="space-y-4">
      {/* Mandatory Veterinary Disclaimer */}
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
        <p className="font-extrabold">⚠️ Important Veterinary Disclaimer</p>
        <p className="mt-0.5 leading-relaxed">
          This checker is for educational and early-observation guidance only and is{" "}
          <span className="font-bold">not a veterinary diagnosis</span>. Urgent symptoms (high fever, pale gums,
          collapse, breathing trouble, blood, or refusal to drink) always require immediate care from a licensed
          veterinarian.
        </p>
      </div>

      {/* Pet selector & guide pills */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-ink sm:text-lg">🩺 Pet Health Checker</h3>
            <p className="text-xs text-muted">Check fever findings, ticks/fleas, and common symptoms step by step.</p>
          </div>
          <select
            value={petType}
            onChange={(e) => setPetType(e.target.value as PetSpecies)}
            className="input bg-white text-sm"
            aria-label="Select pet type for health check"
          >
            {PET_SPECIES_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.emoji} {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {guides.map((guide) => {
            const active = activeGuide?.id === guide.id;
            return (
              <button
                key={guide.id}
                type="button"
                onClick={() => setSelectedSlug(guide.slug)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "border-brand-400 bg-brand-50 text-brand-800 shadow-sm"
                    : "border-gray-200 bg-white text-muted hover:border-brand-200 hover:text-ink"
                }`}
              >
                {CATEGORY_EMOJI[guide.category] ?? "🩺"} {guide.title.split(" & ")[0]}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-muted">Loading health checker guides…</div>
        ) : activeGuide ? (
          <div className="space-y-4">
            {/* Result Status Banner */}
            <div
              className={`rounded-2xl border p-4 ${
                assessment.level === "urgent"
                  ? "border-rose-300 bg-rose-50 text-rose-950"
                  : assessment.level === "monitor"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-emerald-200 bg-emerald-50 text-emerald-950"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide">
                  {assessment.level === "urgent"
                    ? "🚨 Urgent Vet Visit"
                    : assessment.level === "monitor"
                      ? "👀 Monitor Closely"
                      : "✅ Normal"}
                </span>
                <p className="text-sm font-extrabold">{assessment.title}</p>
              </div>
              <p className="mt-1 text-xs leading-relaxed">{assessment.summary}</p>
            </div>

            {/* Baseline */}
            {activeGuide.normal_baseline && (
              <div className="rounded-xl border border-brand-100 bg-brand-50/50 px-3.5 py-2.5 text-xs text-ink">
                <span className="font-bold text-brand-800">Normal Baseline: </span>
                {activeGuide.normal_baseline}
              </div>
            )}

            {/* Fever Temperature Input Mode */}
            {activeGuide.category === "fever" && (
              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-ink">Optional Digital Thermometer Reading</p>
                  <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setTempUnit("F")}
                      className={`rounded-md px-2.5 py-1 ${tempUnit === "F" ? "bg-brand-600 text-white" : "text-muted"}`}
                    >
                      °F
                    </button>
                    <button
                      type="button"
                      onClick={() => setTempUnit("C")}
                      className={`rounded-md px-2.5 py-1 ${tempUnit === "C" ? "bg-brand-600 text-white" : "text-muted"}`}
                    >
                      °C
                    </button>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    step="0.1"
                    value={tempInput}
                    onChange={(e) => setTempInput(e.target.value)}
                    placeholder={tempUnit === "F" ? `e.g. ${range.min.toFixed(1)}` : "e.g. 38.6"}
                    className="input w-40 bg-white text-sm font-semibold"
                  />
                  <span className="text-xs text-muted">
                    Normal {petType}:{" "}
                    {tempUnit === "F"
                      ? `${range.min.toFixed(1)}°F – ${range.max.toFixed(1)}°F`
                      : `${(((range.min - 32) * 5) / 9).toFixed(1)}°C – ${(((range.max - 32) * 5) / 9).toFixed(1)}°C`}
                    {tempReadingF !== null ? ` · Entered: ${tempReadingF.toFixed(1)}°F` : ""}
                  </span>
                </div>
              </div>
            )}

            {/* Two-column body check & symptom checklist */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-ink">
                  1. How to Check Step by Step
                </p>
                <ul className="mt-2.5 space-y-2">
                  {(activeGuide.how_to_check_steps ?? []).map((step, idx) => (
                    <li key={idx}>
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedSteps[String(idx)])}
                          onChange={(e) =>
                            setCheckedSteps((prev) => ({ ...prev, [String(idx)]: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 rounded accent-brand-600"
                        />
                        <span className={checkedSteps[String(idx)] ? "line-through text-muted" : ""}>{step}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-ink">
                  2. Select Any Symptoms Observed
                </p>
                <ul className="mt-2.5 space-y-2">
                  {(activeGuide.symptom_checklist ?? []).map((symptom) => (
                    <li key={symptom.id}>
                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2 text-xs transition ${
                          checkedSymptoms[symptom.id]
                            ? symptom.is_red_flag
                              ? "border-rose-300 bg-rose-50 text-rose-950"
                              : "border-amber-300 bg-amber-50 text-amber-950"
                            : "border-gray-100 bg-gray-50/70 text-ink hover:border-gray-200"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(checkedSymptoms[symptom.id])}
                          onChange={(e) =>
                            setCheckedSymptoms((prev) => ({ ...prev, [symptom.id]: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 rounded accent-rose-600"
                        />
                        <span className="flex-1">{symptom.label}</span>
                        {symptom.is_red_flag && (
                          <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Red flag
                          </span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Safe home care & Urgent vet signs */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-800">
                  Safe Supportive Home Care
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-ink">
                  {(activeGuide.home_care_tips ?? []).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-rose-800">
                  When to See a Vet Immediately
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-ink">
                  {(activeGuide.when_to_visit_vet ?? []).map((flag, idx) => (
                    <li key={idx}>{flag}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-muted">No health guides found for this pet type.</div>
        )}
      </div>

      {/* Non-intrusive Supportive Products */}
      {supportiveProducts.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold text-ink">Supportive Care Essentials</p>
              <p className="text-[11px] text-muted">
                Ranked products for supportive care (never replaces veterinary treatment for urgent signs).
              </p>
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {supportiveProducts.map((prod) => (
              <Link
                key={prod.id}
                to={`/product/${prod.id}`}
                className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-2.5 transition hover:border-brand-200 hover:bg-brand-50/40"
              >
                <img
                  src={prod.image}
                  alt={prod.name}
                  className="h-14 w-14 shrink-0 rounded-lg border border-gray-100 bg-white object-contain p-1"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{prod.name}</p>
                  <p className="text-[11px] text-muted">{prod.brand}</p>
                  <p className="text-xs font-extrabold text-brand-700">
                    {formatInr(calculateDiscountedPrice(prod.price, prod.discount))}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
