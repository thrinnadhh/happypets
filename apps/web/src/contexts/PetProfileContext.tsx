import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  deleteUserPetProfile,
  fetchPersonalizedFeed,
  fetchUserPetProfiles,
  saveUserPetProfile,
  setActiveUserPetProfile,
  type PersonalizedFeedResponse,
} from "@/lib/careHub";
import type { PetProfile } from "@/types";

const GUEST_STORAGE_KEY = "thp_guest_pet_profiles_v1";
const PERSONALIZATION_PAUSED_KEY = "thp_browse_all_pets_v1";

type PetProfileInput = Omit<PetProfile, "id" | "user_id" | "is_guest"> & { id?: string };

type PetProfileContextValue = {
  profiles: PetProfile[];
  activePet: PetProfile | null;
  personalizedFeed: PersonalizedFeedResponse | null;
  loading: boolean;
  browsingAllPets: boolean;
  drawerOpen: boolean;
  drawerTab: "profile" | "feeding" | "health" | "docs";
  openDrawer: (tab?: "profile" | "feeding" | "health" | "docs") => void;
  closeDrawer: () => void;
  savePet: (input: PetProfileInput) => Promise<PetProfile>;
  selectPet: (profileId: string) => Promise<void>;
  deletePet: (profileId: string) => Promise<void>;
  browseAllPets: () => void;
  resumePersonalization: () => void;
  refreshFeed: () => Promise<void>;
};

const PetProfileContext = createContext<PetProfileContextValue | undefined>(undefined);

function readGuestProfiles(): PetProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PetProfile[]) : [];
  } catch {
    return [];
  }
}

function writeGuestProfiles(profiles: PetProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore storage quota errors
  }
}

export function PetProfileProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<PetProfile[]>(() => readGuestProfiles());
  const [loading, setLoading] = useState(false);
  const [browsingAllPets, setBrowsingAllPets] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(PERSONALIZATION_PAUSED_KEY) === "1";
  });
  const [personalizedFeed, setPersonalizedFeed] = useState<PersonalizedFeedResponse | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"profile" | "feeding" | "health" | "docs">("profile");
  const syncedUserRef = useRef<string | null>(null);

  const activePet = useMemo(() => {
    if (!profiles.length) return null;
    return profiles.find((p) => p.is_active_profile) ?? profiles[0] ?? null;
  }, [profiles]);

  // Sync & merge guest profiles to Supabase on sign-in
  useEffect(() => {
    if (!user?.id) {
      syncedUserRef.current = null;
      return;
    }
    if (syncedUserRef.current === user.id) return;
    syncedUserRef.current = user.id;

    let cancelled = false;
    const sync = async (): Promise<void> => {
      setLoading(true);
      try {
        const guestProfiles = readGuestProfiles();
        let remoteProfiles = await fetchUserPetProfiles(user.id);

        if (guestProfiles.length > 0 && remoteProfiles.length === 0) {
          const uploaded: PetProfile[] = [];
          for (const gp of guestProfiles) {
            const saved = await saveUserPetProfile(user.id, {
              pet_name: gp.pet_name,
              pet_type: gp.pet_type,
              breed: gp.breed,
              age_months: gp.age_months,
              life_stage: gp.life_stage,
              weight_kg: gp.weight_kg,
              activity_level: gp.activity_level,
              health_concerns: gp.health_concerns ?? [],
              avatar_url: gp.avatar_url ?? null,
              is_active_profile: gp.is_active_profile,
            });
            uploaded.push(saved);
          }
          writeGuestProfiles([]);
          remoteProfiles = uploaded;
        } else if (guestProfiles.length > 0) {
          writeGuestProfiles([]);
        }

        if (!cancelled) {
          setProfiles(remoteProfiles);
        }
      } catch (err) {
        console.warn("[pet-profiles] sync failed:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void sync();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const refreshFeed = useCallback(async (): Promise<void> => {
    if (!activePet || browsingAllPets) {
      setPersonalizedFeed(null);
      return;
    }
    const feed = await fetchPersonalizedFeed({
      petType: activePet.pet_type,
      lifeStage: activePet.life_stage,
      concerns: activePet.health_concerns ?? [],
    });
    setPersonalizedFeed(feed);
  }, [activePet, browsingAllPets]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  const savePet = useCallback(
    async (input: PetProfileInput): Promise<PetProfile> => {
      setBrowsingAllPets(false);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(PERSONALIZATION_PAUSED_KEY);
      }

      if (user?.id) {
        const saved = await saveUserPetProfile(user.id, {
          ...input,
          is_active_profile: true,
        });
        const updated = await fetchUserPetProfiles(user.id);
        setProfiles(updated);
        return saved;
      }

      const now = new Date().toISOString();
      const guestId = input.id && input.id.startsWith("guest-") ? input.id : `guest-${Date.now()}`;
      const record: PetProfile = {
        id: guestId,
        pet_name: input.pet_name.trim(),
        pet_type: input.pet_type,
        breed: input.breed?.trim() || null,
        age_months: input.age_months ?? null,
        life_stage: input.life_stage,
        weight_kg: input.weight_kg ?? null,
        activity_level: input.activity_level,
        health_concerns: input.health_concerns ?? [],
        avatar_url: input.avatar_url ?? null,
        is_active_profile: true,
        updated_at: now,
        is_guest: true,
      };
      setProfiles((prev) => {
        const others = prev
          .filter((p) => p.id !== guestId)
          .map((p) => ({ ...p, is_active_profile: false }));
        const next = [record, ...others];
        writeGuestProfiles(next);
        return next;
      });
      return record;
    },
    [user?.id],
  );

  const selectPet = useCallback(
    async (profileId: string): Promise<void> => {
      setBrowsingAllPets(false);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(PERSONALIZATION_PAUSED_KEY);
      }

      setProfiles((prev) => {
        const next = prev.map((p) => ({ ...p, is_active_profile: p.id === profileId }));
        if (!user?.id) writeGuestProfiles(next);
        return next;
      });
      if (user?.id && !profileId.startsWith("guest-")) {
        await setActiveUserPetProfile(user.id, profileId);
      }
    },
    [user?.id],
  );

  const deletePet = useCallback(
    async (profileId: string): Promise<void> => {
      if (user?.id && !profileId.startsWith("guest-")) {
        await deleteUserPetProfile(user.id, profileId);
        const updated = await fetchUserPetProfiles(user.id);
        setProfiles(updated);
        return;
      }
      setProfiles((prev) => {
        const remaining = prev.filter((p) => p.id !== profileId);
        if (remaining.length && !remaining.some((p) => p.is_active_profile)) {
          remaining[0] = { ...remaining[0], is_active_profile: true };
        }
        writeGuestProfiles(remaining);
        return remaining;
      });
    },
    [user?.id],
  );

  const browseAllPets = useCallback(() => {
    setBrowsingAllPets(true);
    setPersonalizedFeed(null);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PERSONALIZATION_PAUSED_KEY, "1");
    }
  }, []);

  const resumePersonalization = useCallback(() => {
    setBrowsingAllPets(false);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PERSONALIZATION_PAUSED_KEY);
    }
  }, []);

  const openDrawer = useCallback((tab: "profile" | "feeding" | "health" | "docs" = "profile") => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo<PetProfileContextValue>(
    () => ({
      profiles,
      activePet,
      personalizedFeed,
      loading,
      browsingAllPets,
      drawerOpen,
      drawerTab,
      openDrawer,
      closeDrawer,
      savePet,
      selectPet,
      deletePet,
      browseAllPets,
      resumePersonalization,
      refreshFeed,
    }),
    [
      profiles,
      activePet,
      personalizedFeed,
      loading,
      browsingAllPets,
      drawerOpen,
      drawerTab,
      openDrawer,
      closeDrawer,
      savePet,
      selectPet,
      deletePet,
      browseAllPets,
      resumePersonalization,
      refreshFeed,
    ],
  );

  return <PetProfileContext.Provider value={value}>{children}</PetProfileContext.Provider>;
}

export function usePetProfile(): PetProfileContextValue {
  const ctx = useContext(PetProfileContext);
  if (!ctx) throw new Error("usePetProfile must be used inside PetProfileProvider.");
  return ctx;
}
