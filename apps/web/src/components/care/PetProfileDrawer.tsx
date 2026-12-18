import { FormEvent, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { CloseIcon } from "@/components/common/Icons";
import { CareDocumentsPanel } from "@/components/care/CareDocumentsPanel";
import { FeedingGuidePanel } from "@/components/care/FeedingGuidePanel";
import { PetHealthChecker } from "@/components/care/PetHealthChecker";
import { useAuth } from "@/contexts/AuthContext";
import { usePetProfile } from "@/contexts/PetProfileContext";
import {
  HEALTH_CONCERN_OPTIONS,
  PET_SPECIES_OPTIONS,
  type PetActivityLevel,
  type PetLifeStage,
  type PetProfile,
  type PetSpecies,
} from "@/types";

export function PetProfileDrawer(): JSX.Element {
  const { user } = useAuth();
  const {
    profiles,
    activePet,
    drawerOpen,
    drawerTab,
    openDrawer,
    closeDrawer,
    savePet,
    selectPet,
    deletePet,
    browseAllPets,
    browsingAllPets,
    resumePersonalization,
  } = usePetProfile();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [petName, setPetName] = useState("");
  const [petType, setPetType] = useState<PetSpecies>("dog");
  const [breed, setBreed] = useState("");
  const [ageMonths, setAgeMonths] = useState("");
  const [lifeStage, setLifeStage] = useState<PetLifeStage>("adult");
  const [weightKg, setWeightKg] = useState("");
  const [activityLevel, setActivityLevel] = useState<PetActivityLevel>("moderate");
  const [concerns, setConcerns] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!drawerOpen) return;
    setNotice("");
    setError("");
  }, [drawerOpen]);

  const startNew = (): void => {
    setEditingId(null);
    setPetName("");
    setPetType("dog");
    setBreed("");
    setAgeMonths("");
    setLifeStage("adult");
    setWeightKg("");
    setActivityLevel("moderate");
    setConcerns([]);
  };

  const startEdit = (profile: PetProfile): void => {
    setEditingId(profile.id);
    setPetName(profile.pet_name);
    setPetType(profile.pet_type);
    setBreed(profile.breed ?? "");
    setAgeMonths(profile.age_months ? String(profile.age_months) : "");
    setLifeStage(profile.life_stage);
    setWeightKg(profile.weight_kg ? String(profile.weight_kg) : "");
    setActivityLevel(profile.activity_level);
    setConcerns(profile.health_concerns ?? []);
  };

  const toggleConcern = (tag: string): void => {
    setConcerns((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!petName.trim()) {
      setError("Please enter your pet's name.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await savePet({
        id: editingId ?? undefined,
        pet_name: petName.trim(),
        pet_type: petType,
        breed: breed.trim() || null,
        age_months: ageMonths.trim() ? Number(ageMonths) : null,
        life_stage: lifeStage,
        weight_kg: weightKg.trim() ? Number(weightKg) : null,
        activity_level: activityLevel,
        health_concerns: concerns,
        avatar_url: null,
        is_active_profile: true,
      });
      setNotice(
        user
          ? `Saved ${petName.trim()}'s profile and synced to your account.`
          : `Saved ${petName.trim()}! Sign in anytime to sync across devices.`,
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save pet profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {drawerOpen && (
        <>
          <motion.button
            type="button"
            aria-label="Close Pet Hub"
            onClick={closeDrawer}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-ink/30 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-page shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-brand-100 bg-white px-4 py-3.5 sm:px-5">
              <div>
                <p className="text-base font-extrabold text-ink">
                  {activePet ? `🐾 ${activePet.pet_name}'s Care Hub` : "🐾 Add Your Pet"}
                </p>
                <p className="text-[11px] text-muted">
                  Personalize rankings, daily feeding portions &amp; quick health checks.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 text-muted hover:bg-brand-50 hover:text-brand-700"
              >
                <CloseIcon />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1.5 border-b border-gray-200 bg-white px-4 py-2 sm:px-5">
              {[
                { key: "profile" as const, label: "My Pets" },
                { key: "feeding" as const, label: "Feeding" },
                { key: "health" as const, label: "Health" },
                { key: "docs" as const, label: "PDFs" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => openDrawer(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    drawerTab === t.key
                      ? "bg-brand-gradient text-ink shadow-glow-sm"
                      : "text-muted hover:bg-gray-100 hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <Link
                to="/pet-care"
                onClick={closeDrawer}
                className="ml-auto text-[11px] font-bold text-brand-700 hover:underline"
              >
                Full Page →
              </Link>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {drawerTab === "profile" && (
                <>
                  {/* Saved Pets Switcher */}
                  {profiles.length > 0 && (
                    <div className="card p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold uppercase tracking-wide text-muted">
                          Saved Pet Profiles
                        </p>
                        <div className="flex items-center gap-2">
                          {browsingAllPets ? (
                            <button
                              type="button"
                              onClick={resumePersonalization}
                              className="text-[11px] font-bold text-brand-700 hover:underline"
                            >
                              Resume Personalization
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={browseAllPets}
                              className="text-[11px] font-semibold text-muted hover:text-ink hover:underline"
                            >
                              Browse All Pets
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={startNew}
                            className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800"
                          >
                            + New
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {profiles.map((p) => {
                          const sp = PET_SPECIES_OPTIONS.find((s) => s.value === p.pet_type);
                          const isCurrent = p.id === activePet?.id && !browsingAllPets;
                          return (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                                isCurrent ? "border-brand-400 bg-brand-50/70" : "border-gray-200 bg-white"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => void selectPet(p.id)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span className="text-xl">{sp?.emoji ?? "🐾"}</span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-extrabold text-ink">{p.pet_name}</p>
                                  <p className="truncate text-[11px] text-muted">
                                    {sp?.label}
                                    {p.breed ? ` · ${p.breed}` : ""}
                                    {p.weight_kg ? ` · ${p.weight_kg} kg` : ""}
                                  </p>
                                </div>
                              </button>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEdit(p)}
                                  className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-semibold text-ink hover:bg-gray-50"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deletePet(p.id)}
                                  className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Quick 1-step Setup Form */}
                  <form onSubmit={(e) => void handleSubmit(e)} className="card p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-extrabold text-ink">
                        {editingId ? "Edit Pet Profile" : "Add Your Pet (Takes 20 seconds)"}
                      </p>
                      {!user && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Works without login
                        </span>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Pet Name *</span>
                        <input
                          type="text"
                          value={petName}
                          onChange={(e) => setPetName(e.target.value)}
                          placeholder="e.g. Bruno"
                          className="input w-full bg-white text-base sm:text-sm"
                          required
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Pet Type *</span>
                        <select
                          value={petType}
                          onChange={(e) => setPetType(e.target.value as PetSpecies)}
                          className="input w-full bg-white text-base sm:text-sm"
                        >
                          {PET_SPECIES_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.emoji} {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Breed (optional)</span>
                        <input
                          type="text"
                          value={breed}
                          onChange={(e) => setBreed(e.target.value)}
                          placeholder="e.g. Golden Retriever, Persian"
                          className="input w-full bg-white text-base sm:text-sm"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Life Stage</span>
                        <select
                          value={lifeStage}
                          onChange={(e) => setLifeStage(e.target.value as PetLifeStage)}
                          className="input w-full bg-white text-base sm:text-sm"
                        >
                          <option value="puppy_kitten">Puppy / Kitten / Young</option>
                          <option value="adult">Adult</option>
                          <option value="senior">Senior</option>
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Weight (kg)</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0.01"
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          placeholder="e.g. 12"
                          className="input w-full bg-white text-base sm:text-sm"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink">Age (months)</span>
                        <input
                          type="number"
                          min="0"
                          value={ageMonths}
                          onChange={(e) => setAgeMonths(e.target.value)}
                          placeholder="e.g. 18"
                          className="input w-full bg-white text-base sm:text-sm"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-ink">Activity Level</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(["low", "moderate", "high"] as PetActivityLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setActivityLevel(lvl)}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize transition ${
                              activityLevel === lvl
                                ? "border-brand-400 bg-brand-50 text-brand-800"
                                : "border-gray-200 bg-white text-muted"
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </label>

                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-ink">Health Focus (optional)</span>
                      <div className="flex flex-wrap gap-1.5">
                        {HEALTH_CONCERN_OPTIONS.map((c) => {
                          const selected = concerns.includes(c.value);
                          return (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => toggleConcern(c.value)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                                selected
                                  ? "border-brand-400 bg-brand-100 text-brand-900"
                                  : "border-gray-200 bg-gray-50 text-muted hover:border-brand-200"
                              }`}
                            >
                              {c.emoji} {c.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {error && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {error}
                      </p>
                    )}
                    {notice && (
                      <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                        {notice}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-primary w-full py-2.5 text-sm font-extrabold"
                    >
                      {saving ? "Saving…" : editingId ? "Update Pet Profile" : "Save & Personalize Shop"}
                    </button>
                  </form>
                </>
              )}

              {drawerTab === "feeding" && <FeedingGuidePanel compact />}
              {drawerTab === "health" && <PetHealthChecker />}
              {drawerTab === "docs" && <CareDocumentsPanel />}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
