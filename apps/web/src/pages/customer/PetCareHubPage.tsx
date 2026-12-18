import { useState } from "react";
import { Link } from "react-router-dom";
import { CareDocumentsPanel } from "@/components/care/CareDocumentsPanel";
import { FeedingGuidePanel } from "@/components/care/FeedingGuidePanel";
import { PetHealthChecker } from "@/components/care/PetHealthChecker";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { usePetProfile } from "@/contexts/PetProfileContext";
import { PET_SPECIES_OPTIONS } from "@/types";

export function PetCareHubPage(): JSX.Element {
  const { activePet, openDrawer } = usePetProfile();
  const [tab, setTab] = useState<"feeding" | "health" | "docs">("feeding");
  const species = activePet ? PET_SPECIES_OPTIONS.find((s) => s.value === activePet.pet_type) : null;

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-3 pt-4 pb-24 md:px-6 md:py-8 md:pb-12">
        <div className="card flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-brand-50 via-white to-amber-50 p-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-700">
              Pet Care Hub
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold text-ink">
              {activePet
                ? `${species?.emoji ?? "🐾"} ${activePet.pet_name}'s Feeding & Health Guide`
                : "Feeding Guidelines & Quick Health Checker"}
            </h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              Calculate daily meal portions or run step-by-step checks for fever, ticks, fleas, and common issues.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openDrawer("profile")}
              className="btn-secondary px-4 py-2 text-xs font-bold"
            >
              {activePet ? "Edit / Switch Pet" : "+ Add Your Pet"}
            </button>
            <Link to="/customer/home" className="btn-primary px-4 py-2 text-xs font-bold">
              Shop for {activePet ? activePet.pet_name : "Pets"}
            </Link>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="inline-flex w-fit rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setTab("feeding")}
            className={`rounded-lg px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
              tab === "feeding" ? "bg-brand-gradient text-ink shadow-glow-sm" : "text-muted hover:text-ink"
            }`}
          >
            🥣 Feeding Guidelines
          </button>
          <button
            type="button"
            onClick={() => setTab("health")}
            className={`rounded-lg px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
              tab === "health" ? "bg-brand-gradient text-ink shadow-glow-sm" : "text-muted hover:text-ink"
            }`}
          >
            🩺 Fever, Ticks &amp; Health Check
          </button>
          <button
            type="button"
            onClick={() => setTab("docs")}
            className={`rounded-lg px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
              tab === "docs" ? "bg-brand-gradient text-ink shadow-glow-sm" : "text-muted hover:text-ink"
            }`}
          >
            📄 PDFs &amp; Write Guide
          </button>
        </div>

        {tab === "feeding" ? (
          <FeedingGuidePanel />
        ) : tab === "health" ? (
          <PetHealthChecker />
        ) : (
          <CareDocumentsPanel />
        )}
      </main>
    </PageTransition>
  );
}
