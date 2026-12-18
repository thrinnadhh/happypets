import { usePetProfile } from "@/contexts/PetProfileContext";
import { PET_SPECIES_OPTIONS } from "@/types";

export function HeaderPetProfileButton(): JSX.Element {
  const { activePet, browsingAllPets, openDrawer } = usePetProfile();
  const species = activePet
    ? PET_SPECIES_OPTIONS.find((s) => s.value === activePet.pet_type)
    : null;

  return (
    <button
      type="button"
      onClick={() => openDrawer("profile")}
      className="inline-flex h-9 max-w-[138px] cursor-pointer items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50/90 px-2.5 text-xs font-extrabold text-brand-900 shadow-sm transition hover:border-brand-400 hover:bg-brand-100 active:scale-95 sm:max-w-[190px] sm:px-3"
      aria-label={activePet ? `Switch or edit ${activePet.pet_name}` : "Add your pet profile"}
    >
      <span className="shrink-0 text-sm leading-none">{species?.emoji ?? "🐾"}</span>
      <span className="truncate">
        {activePet && !browsingAllPets
          ? `${activePet.pet_name}${activePet.weight_kg ? ` · ${activePet.weight_kg}kg` : ""}`
          : "Add Pet"}
      </span>
      <span className="hidden shrink-0 text-[10px] text-brand-700 sm:inline">▾</span>
    </button>
  );
}
