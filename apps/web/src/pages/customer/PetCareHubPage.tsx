import { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { CareDocumentsPanel } from "@/components/care/CareDocumentsPanel";
import { FeedingGuidePanel } from "@/components/care/FeedingGuidePanel";
import { PetHealthChecker } from "@/components/care/PetHealthChecker";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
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
            <Link to="/" className="btn-primary px-4 py-2 text-xs font-bold">
              Shop for {activePet ? activePet.pet_name : "Pets"}
            </Link>
          </div>
        </div>

        {/* Mode toggle with sliding underline sweep */}
        <div className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-0 no-scrollbar">
          {[
            { key: "feeding" as const, label: "🥣 Feeding Guidelines" },
            { key: "health" as const, label: "🩺 Fever, Ticks & Health Check" },
            { key: "docs" as const, label: "📄 PDFs & Write Guide" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`pressable relative shrink-0 px-3.5 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
                tab === item.key ? "text-brand-800" : "text-muted hover:text-ink"
              }`}
            >
              {item.label}
              {tab === item.key && (
                <motion.span
                  layoutId="careHubTabUnderline"
                  transition={{ duration: 0.24, ease: [0.3, 0.9, 0.3, 1] }}
                  className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-brand-600"
                />
              )}
            </button>
          ))}
        </div>

        {tab === "feeding" ? (
          <FeedingGuidePanel />
        ) : tab === "health" ? (
          <PetHealthChecker />
        ) : (
          <CareDocumentsPanel />
        )}
      </main>
      <SiteFooter />
    </PageTransition>
  );
}
