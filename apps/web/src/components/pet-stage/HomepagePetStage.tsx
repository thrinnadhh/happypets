import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fetchPublicPetSpotlights, PetSpotlight } from "@/lib/petSpotlights";
import { PET_MANIFEST, PetManifestEntry, TreatParticleKind } from "./petManifest";
import { PetSprite } from "./PetSprite";
import { ActiveParticle, MAX_ACTIVE_PARTICLES, TreatParticles } from "./TreatParticles";

let cachedSpotlightsPromise: Promise<Record<string, PetSpotlight>> | null = null;

function loadSpotlightsMap(): Promise<Record<string, PetSpotlight>> {
  if (!cachedSpotlightsPromise) {
    cachedSpotlightsPromise = fetchPublicPetSpotlights()
      .then((list) => {
        const map: Record<string, PetSpotlight> = {};
        for (const item of list) {
          map[item.slot_key] = item;
        }
        return map;
      })
      .catch(() => ({}));
  }
  return cachedSpotlightsPromise;
}

function usePetSpotlights(): Record<string, PetSpotlight> {
  const [spotlights, setSpotlights] = useState<Record<string, PetSpotlight>>({});
  useEffect(() => {
    let active = true;
    void loadSpotlightsMap().then((map) => {
      if (active) setSpotlights(map);
    });
    return () => {
      active = false;
    };
  }, []);
  return spotlights;
}

const PETS_PAUSED_STORAGE_KEY = "happypets_pets_paused";

const ZONE_POSITION: Record<string, string> = {
  "hero-top-left": "left-3 top-3 sm:left-6 sm:top-4",
  "hero-top-right": "right-4 top-3 sm:right-[10%] sm:top-5",
  "hero-left": "left-2 bottom-1 sm:left-4 sm:bottom-2",
  "hero-right": "right-2 bottom-10 sm:right-[18%] sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2",
  "hero-bottom-right": "right-3 bottom-1 sm:right-6 sm:bottom-2",
};

const ZONE_COORDS: Record<string, { x: number; y: number }> = {
  "hero-top-left": { x: 10, y: 15 },
  "hero-top-right": { x: 84, y: 22 },
  "hero-left": { x: 11, y: 74 },
  "hero-right": { x: 68, y: 46 },
  "hero-bottom-right": { x: 88, y: 76 },
};

const ARRIVAL_DELAYS: Record<string, number> = {
  "hero-right": 400,
  "hero-left": 450,
  "hero-top-right": 470,
  "hero-bottom-right": 500,
};

const TOSSED_TREATS = [
  { id: "dog-bone", emoji: "🦴", targetX: 68, peakY: 22, targetY: 44, duration: 0.42 },
  { id: "cat-fish", emoji: "🐟", targetX: 11, peakY: 44, targetY: 74, duration: 0.46 },
  { id: "bird-seed", emoji: "🌻", targetX: 84, peakY: 12, targetY: 22, duration: 0.48 },
  { id: "corgi-bone", emoji: "🦴", targetX: 88, peakY: 40, targetY: 76, duration: 0.52 },
];

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readInitialPaused(): boolean {
  try {
    return localStorage.getItem(PETS_PAUSED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function HeroPetOverlay({
  tossTrigger,
  onTossTreat,
}: {
  tossTrigger: number;
  onTossTreat: () => void;
}): JSX.Element {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [userPaused, setUserPaused] = useState(readInitialPaused);
  const [tabHidden, setTabHidden] = useState(false);
  const [offScreen, setOffScreen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [celebrateSignal, setCelebrateSignal] = useState(0);
  const [tossedBurstId, setTossedBurstId] = useState(0);
  const [particles, setParticles] = useState<ActiveParticle[]>([]);
  const spotlights = usePetSpotlights();

  const effectivelyPaused = userPaused || tabHidden || offScreen;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = (): void => setReducedMotion(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const handleVisibility = (): void => {
      setTabHidden(document.visibilityState === "hidden");
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        setOffScreen(!entries[0]?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const spawnBurst = useCallback(
    (xPercent: number, yPercent: number, primary: TreatParticleKind, secondary: TreatParticleKind) => {
      if (reducedMotion || effectivelyPaused) return;
      const batch: ActiveParticle[] = [
        { id: `${Date.now()}-1-${Math.random()}`, kind: primary, xPercent, yPercent, dx: -28, dy: -54, rotate: -25 },
        { id: `${Date.now()}-2-${Math.random()}`, kind: secondary, xPercent, yPercent, dx: 26, dy: -62, rotate: 20 },
        { id: `${Date.now()}-3-${Math.random()}`, kind: "sparkle", xPercent, yPercent, dx: 6, dy: -74, rotate: 35 },
      ];
      setParticles((prev) => [...prev, ...batch].slice(-MAX_ACTIVE_PARTICLES));
      window.setTimeout(() => {
        const ids = new Set(batch.map((b) => b.id));
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 1050);
    },
    [effectivelyPaused, reducedMotion],
  );

  // Trigger treat toss flight + eat-then-smile sequence when parent increments tossTrigger or cart-add fires
  useEffect(() => {
    if (!tossTrigger || reducedMotion || effectivelyPaused) return;
    setTossedBurstId(tossTrigger);
    setCelebrateSignal((c) => c + 1);
    const timer = window.setTimeout(() => {
      setTossedBurstId((current) => (current === tossTrigger ? 0 : current));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [effectivelyPaused, reducedMotion, tossTrigger]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent): void => {
      if (reducedMotion || effectivelyPaused) return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      setParallax({ x: nx, y: ny });
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [effectivelyPaused, reducedMotion]);

  const togglePause = (): void => {
    setUserPaused((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PETS_PAUSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      window.dispatchEvent(new CustomEvent("happypets:pets-pause", { detail: next }));
      return next;
    });
  };

  const heroPets = PET_MANIFEST.filter((p) => p.zone.startsWith("hero-"));

  const handleTreatPhase = useCallback(
    (pet: PetManifestEntry, phase: "bite" | "smile") => {
      const coords = ZONE_COORDS[pet.zone] ?? { x: 50, y: 50 };
      if (phase === "bite") {
        spawnBurst(coords.x, coords.y, "crumb", "sparkle");
      } else {
        spawnBurst(coords.x, coords.y - 6, "heart", pet.favoriteTreat);
      }
    },
    [spawnBurst],
  );

  const handleTossClick = (): void => {
    if (userPaused) {
      setUserPaused(false);
      try {
        localStorage.setItem(PETS_PAUSED_STORAGE_KEY, "false");
      } catch {
        // Ignore storage quota errors
      }
      window.dispatchEvent(new CustomEvent("happypets:pets-pause", { detail: false }));
    }
    onTossTreat();
  };

  return (
    <div
      ref={stageRef}
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <TreatParticles particles={particles} reducedMotion={reducedMotion} />

      {/* Arcing tossed treats aimed straight at each pet's mouth */}
      <AnimatePresence>
        {tossedBurstId > 0 && !reducedMotion && !effectivelyPaused
          ? TOSSED_TREATS.map((treat) => (
              <motion.span
                key={`${tossedBurstId}-${treat.id}`}
                initial={{ opacity: 0, left: "48%", top: "86%", scale: 0.65, rotate: -25 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  left: ["48%", `${(48 + treat.targetX) / 2}%`, `${treat.targetX}%`],
                  top: ["86%", `${treat.peakY}%`, `${treat.targetY}%`],
                  scale: [0.7, 1.35, 0.9, 0.4],
                  rotate: 260,
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: treat.duration, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-2xl sm:text-3xl drop-shadow-glow"
                aria-hidden="true"
              >
                {treat.emoji}
              </motion.span>
            ))
          : null}
      </AnimatePresence>

      {/* Hero peripheral pets */}
      {heroPets.map((pet) => (
        <div key={pet.id} className={`pointer-events-none absolute ${ZONE_POSITION[pet.zone] ?? ""}`}>
          <PetSprite
            pet={pet}
            paused={effectivelyPaused}
            reducedMotion={reducedMotion}
            celebrateSignal={celebrateSignal}
            arrivalDelayMs={ARRIVAL_DELAYS[pet.zone] ?? 440}
            parallax={parallax}
            spotlight={pet.spotlightSlotKey ? spotlights[pet.spotlightSlotKey] : undefined}
            onPetInteract={(clickedPet: PetManifestEntry) => {
              const coords = ZONE_COORDS[clickedPet.zone] ?? { x: 50, y: 50 };
              spawnBurst(coords.x, coords.y, clickedPet.favoriteTreat, clickedPet.secondaryParticle);
            }}
            onTreatPhase={handleTreatPhase}
          />
        </div>
      ))}

      {/* Subtle Toss-a-Treat & Pause/Play controls in bottom-center/top-right open space */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/70 bg-white/85 px-2.5 py-1 shadow-soft backdrop-blur-md">
        <button
          type="button"
          onClick={handleTossClick}
          className="rounded-full bg-brand-gradient px-3 py-1 text-[11px] font-bold text-ink transition hover:opacity-90 active:scale-95"
        >
          Toss a Treat 🦴
        </button>
        <button
          type="button"
          onClick={togglePause}
          className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:bg-gray-100 hover:text-ink"
          aria-pressed={userPaused}
        >
          {userPaused ? "▶ Play Pets" : "⏸ Pause Pets"}
        </button>
      </div>
    </div>
  );
}

export function HomepagePetStage({
  tossTrigger,
}: {
  tossTrigger: number;
}): JSX.Element {
  const [userPaused, setUserPaused] = useState(readInitialPaused);
  const [tabHidden, setTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [celebrateSignal, setCelebrateSignal] = useState(0);
  const [particles, setParticles] = useState<ActiveParticle[]>([]);
  const spotlights = usePetSpotlights();

  useEffect(() => {
    const syncPause = (): void => setUserPaused(readInitialPaused());
    const syncCustomPause = (event: Event): void => {
      const detail = (event as CustomEvent<boolean>).detail;
      if (typeof detail === "boolean") setUserPaused(detail);
    };
    window.addEventListener("storage", syncPause);
    window.addEventListener("happypets:pets-pause", syncCustomPause);
    return () => {
      window.removeEventListener("storage", syncPause);
      window.removeEventListener("happypets:pets-pause", syncCustomPause);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = (): void => setReducedMotion(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const handleVisibility = (): void => setTabHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (!tossTrigger || reducedMotion || userPaused || tabHidden) return;
    setCelebrateSignal((c) => c + 1);
  }, [reducedMotion, tabHidden, tossTrigger, userPaused]);

  const edgePets = PET_MANIFEST.filter((p) => p.zone.startsWith("edge-") || p.zone.startsWith("lower-"));
  const edgePositions: Record<string, string> = {
    "edge-right": "right-2 top-[44%]",
    "edge-left": "left-2 top-[56%]",
    "lower-left": "left-2 bottom-[18%]",
    "lower-right": "right-2 bottom-[14%]",
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[15] hidden overflow-hidden 2xl:block" aria-hidden="true">
      <TreatParticles particles={particles} reducedMotion={reducedMotion} />
      {edgePets.map((pet) => (
        <div key={pet.id} className={`pointer-events-none absolute ${edgePositions[pet.zone] ?? ""}`}>
          <PetSprite
            pet={pet}
            paused={userPaused || tabHidden}
            reducedMotion={reducedMotion}
            celebrateSignal={celebrateSignal}
            parallax={{ x: 0, y: 0 }}
            spotlight={pet.spotlightSlotKey ? spotlights[pet.spotlightSlotKey] : undefined}
            onPetInteract={(clickedPet) => {
              if (reducedMotion || userPaused) return;
              const isLeft = clickedPet.zone.includes("left");
              const batch: ActiveParticle[] = [
                {
                  id: `${Date.now()}-edge-1`,
                  kind: clickedPet.favoriteTreat,
                  xPercent: isLeft ? 5 : 93,
                  yPercent: 52,
                  dx: isLeft ? 32 : -32,
                  dy: -50,
                  rotate: 18,
                },
                {
                  id: `${Date.now()}-edge-2`,
                  kind: clickedPet.secondaryParticle,
                  xPercent: isLeft ? 6 : 92,
                  yPercent: 52,
                  dx: isLeft ? 18 : -18,
                  dy: -68,
                  rotate: -20,
                },
              ];
              setParticles((prev) => [...prev, ...batch].slice(-MAX_ACTIVE_PARTICLES));
              window.setTimeout(() => {
                const ids = new Set(batch.map((b) => b.id));
                setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
              }, 1050);
            }}
          />
        </div>
      ))}
    </div>
  );
}
