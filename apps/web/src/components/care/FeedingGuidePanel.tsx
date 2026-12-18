import { useEffect, useMemo, useState } from "react";
import { fetchCareHub } from "@/lib/careHub";
import { usePetProfile } from "@/contexts/PetProfileContext";
import {
  PET_SPECIES_OPTIONS,
  type FeedingGuideline,
  type PetActivityLevel,
  type PetLifeStage,
  type PetSpecies,
} from "@/types";

const DEFAULT_WEIGHT: Record<PetSpecies, number> = {
  dog: 12,
  cat: 4,
  rabbit: 2,
  bird: 0.12,
  hamster: 0.12,
};

const WEIGHT_LIMITS: Record<PetSpecies, { min: number; max: number; step: number }> = {
  dog: { min: 1, max: 60, step: 0.5 },
  cat: { min: 0.5, max: 10, step: 0.2 },
  rabbit: { min: 0.4, max: 5, step: 0.1 },
  bird: { min: 0.03, max: 2, step: 0.02 },
  hamster: { min: 0.03, max: 0.3, step: 0.01 },
};

const ACTIVITY_MULT: Record<PetActivityLevel, number> = {
  low: 0.9,
  moderate: 1.0,
  high: 1.15,
};

const TRANSITION_DAYS = [
  { days: "Days 1–2", oldPct: 75, newPct: 25 },
  { days: "Days 3–4", oldPct: 50, newPct: 50 },
  { days: "Days 5–6", oldPct: 25, newPct: 75 },
  { days: "Day 7+", oldPct: 0, newPct: 100 },
];

export function FeedingGuidePanel({
  productId,
  productCompanyId,
  productName,
  kcalPer100g,
  productNotes,
  compact = false,
}: {
  productId?: string;
  productCompanyId?: string | null;
  productName?: string;
  kcalPer100g?: number | null;
  productNotes?: string | null;
  compact?: boolean;
}): JSX.Element {
  const { activePet } = usePetProfile();
  const [petType, setPetType] = useState<PetSpecies>(activePet?.pet_type ?? "dog");
  const [lifeStage, setLifeStage] = useState<PetLifeStage>(activePet?.life_stage ?? "adult");
  const [activity, setActivity] = useState<PetActivityLevel>(activePet?.activity_level ?? "moderate");
  const [weightKg, setWeightKg] = useState<number>(
    activePet?.weight_kg ?? DEFAULT_WEIGHT[activePet?.pet_type ?? "dog"],
  );
  const [guidelines, setGuidelines] = useState<FeedingGuideline[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activePet) {
      setPetType(activePet.pet_type);
      setLifeStage(activePet.life_stage);
      setActivity(activePet.activity_level);
      setWeightKg(activePet.weight_kg ?? DEFAULT_WEIGHT[activePet.pet_type]);
    }
  }, [activePet?.id]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCareHub(petType)
      .then((res) => {
        if (!cancelled) setGuidelines(res.feedingGuidelines ?? []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [petType]);

  const limits = WEIGHT_LIMITS[petType];

  const handleSpeciesChange = (next: PetSpecies): void => {
    setPetType(next);
    setWeightKg(DEFAULT_WEIGHT[next]);
  };

  const matchedRule = useMemo(() => {
    const candidates = guidelines.filter((g) => g.pet_type === petType && g.is_active);
    const matchesWeight = (g: FeedingGuideline) =>
      weightKg >= g.min_weight_kg && weightKg <= g.max_weight_kg;
    const matchesStage = (g: FeedingGuideline) =>
      g.life_stage === lifeStage || g.life_stage === "all";

    const byPriority = (a: FeedingGuideline, b: FeedingGuideline) =>
      a.priority_rank - b.priority_rank;

    // Product-specific -> Company-specific -> Species baseline
    const prodMatch = productId
      ? candidates.filter((g) => g.product_id === productId && matchesStage(g) && matchesWeight(g)).sort(byPriority)[0]
      : undefined;
    if (prodMatch) return { rule: prodMatch, source: "Product-specific chart" };

    const compMatch = productCompanyId
      ? candidates
          .filter((g) => g.company_id === productCompanyId && !g.product_id && matchesStage(g) && matchesWeight(g))
          .sort(byPriority)[0]
      : undefined;
    if (compMatch) return { rule: compMatch, source: "Company-specific chart" };

    const exactStage = candidates
      .filter((g) => !g.product_id && !g.company_id && g.life_stage === lifeStage && matchesWeight(g))
      .sort(byPriority)[0];
    if (exactStage) return { rule: exactStage, source: "Species baseline chart" };

    const allStage = candidates
      .filter((g) => !g.product_id && !g.company_id && g.life_stage === "all" && matchesWeight(g))
      .sort(byPriority)[0];
    if (allStage) return { rule: allStage, source: "Species baseline chart" };

    const closest = [...candidates]
      .sort((a, b) => {
        const da = Math.abs((a.min_weight_kg + a.max_weight_kg) / 2 - weightKg);
        const db = Math.abs((b.min_weight_kg + b.max_weight_kg) / 2 - weightKg);
        return da - db;
      })[0];
    return closest ? { rule: closest, source: "Nearest species range" } : null;
  }, [guidelines, lifeStage, petType, productCompanyId, productId, weightKg]);

  const portion = useMemo(() => {
    if (!matchedRule) return null;
    const mult = ACTIVITY_MULT[activity];
    const minG = Math.max(1, Math.round(matchedRule.rule.daily_grams_min * mult));
    const maxG = Math.max(minG, Math.round(matchedRule.rule.daily_grams_max * mult));
    const cupsMin = (minG / 100).toFixed(1);
    const cupsMax = (maxG / 100).toFixed(1);
    const kcalRange =
      kcalPer100g && kcalPer100g > 0
        ? `${Math.round((minG * kcalPer100g) / 100)}–${Math.round((maxG * kcalPer100g) / 100)} kcal/day`
        : null;
    return { minG, maxG, cupsMin, cupsMax, kcalRange };
  }, [activity, kcalPer100g, matchedRule]);

  return (
    <div className={compact ? "space-y-4" : "card p-4 sm:p-6 space-y-5"}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-ink sm:text-lg">
            {activePet ? `🥣 Feeding Guide for ${activePet.pet_name}` : "🥣 Daily Feeding Guidelines"}
          </h3>
          <p className="text-xs text-muted">
            {productName
              ? `Tailored portion estimate for ${productName}.`
              : "Adjust species, life stage, and weight to calculate daily portions."}
          </p>
        </div>
        {matchedRule && (
          <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
            {matchedRule.source}
          </span>
        )}
      </div>

      {/* Controls */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Pet Type</span>
          <select
            value={petType}
            onChange={(e) => handleSpeciesChange(e.target.value as PetSpecies)}
            className="input w-full bg-white text-sm"
          >
            {PET_SPECIES_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.emoji} {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Life Stage</span>
          <select
            value={lifeStage}
            onChange={(e) => setLifeStage(e.target.value as PetLifeStage)}
            className="input w-full bg-white text-sm"
          >
            <option value="puppy_kitten">Puppy / Kitten / Young</option>
            <option value="adult">Adult</option>
            <option value="senior">Senior</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Activity</span>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value as PetActivityLevel)}
            className="input w-full bg-white text-sm"
          >
            <option value="low">Low (Indoor / Rest)</option>
            <option value="moderate">Moderate (Daily Walks)</option>
            <option value="high">High (Very Active)</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-muted">
            <span>Weight</span>
            <span className="text-brand-700 font-extrabold">{weightKg} kg</span>
          </span>
          <input
            type="range"
            min={limits.min}
            max={limits.max}
            step={limits.step}
            value={Math.min(limits.max, Math.max(limits.min, weightKg))}
            onChange={(e) => setWeightKg(Number(e.target.value))}
            className="w-full accent-brand-600 mt-2"
          />
          <div className="flex justify-between text-[10px] text-muted">
            <span>{limits.min} kg</span>
            <span>{limits.max} kg</span>
          </div>
        </label>
      </div>

      {/* Results */}
      {loading ? (
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-center text-xs text-muted">
          Loading feeding guidelines…
        </div>
      ) : matchedRule && portion ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">Daily Portion</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">
                {portion.minG}–{portion.maxG} g
              </p>
              <p className="mt-0.5 text-xs text-muted">
                ≈ {portion.cupsMin}–{portion.cupsMax} standard cups/day
                {portion.kcalRange ? ` · ${portion.kcalRange}` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">Meals Per Day</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">
                {matchedRule.rule.meals_per_day} meals
              </p>
              <p className="mt-0.5 text-xs text-muted">
                ≈ {Math.round(((portion.minG + portion.maxG) / 2) / matchedRule.rule.meals_per_day)} g per meal
              </p>
            </div>

            <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-cyan-700">Hydration Hint</p>
              <p className="mt-1 text-sm font-extrabold text-ink">
                {matchedRule.rule.hydration_ml_hint || "Fresh clean water at all times"}
              </p>
              <p className="mt-0.5 text-xs text-muted">Refresh water bowls twice daily.</p>
            </div>
          </div>

          {(matchedRule.rule.notes || productNotes) && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-ink">
              <span className="font-bold">Nutrition note: </span>
              {productNotes || matchedRule.rule.notes}
            </div>
          )}

          {!compact && (
            <div className="rounded-2xl border border-gray-100 bg-white p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink">
                7-Day Food Transition Schedule
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Switching brands? Mix gradually to prevent sensitive-stomach upset.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                {TRANSITION_DAYS.map((step) => (
                  <div key={step.days} className="rounded-xl border border-gray-100 bg-gray-50 p-2.5">
                    <p className="text-[11px] font-bold text-ink">{step.days}</p>
                    <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-gray-200">
                      <div className="bg-amber-400" style={{ width: `${step.oldPct}%` }} />
                      <div className="bg-brand-500" style={{ width: `${step.newPct}%` }} />
                    </div>
                    <p className="mt-1 text-[10px] text-muted">
                      {step.oldPct}% old · {step.newPct}% new
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-muted">
          No feeding guideline configured for this species yet.
        </div>
      )}
    </div>
  );
}
