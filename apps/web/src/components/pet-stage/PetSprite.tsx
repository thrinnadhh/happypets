import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PetManifestEntry } from "./petManifest";

export type PetMood = "idle" | "catching" | "chewing" | "smiling";

interface PetSpriteProps {
  pet: PetManifestEntry;
  paused: boolean;
  reducedMotion: boolean;
  celebrateSignal: number;
  arrivalDelayMs?: number;
  parallax: { x: number; y: number };
  className?: string;
  onPetInteract: (pet: PetManifestEntry) => void;
  onTreatPhase?: (pet: PetManifestEntry, phase: "bite" | "smile") => void;
}

const VISIBILITY_CLASSES: Record<PetManifestEntry["visibility"], string> = {
  all: "block",
  "tablet-up": "hidden md:block",
  "desktop-only": "hidden lg:block",
};

export function PetSprite({
  pet,
  paused,
  reducedMotion,
  celebrateSignal,
  arrivalDelayMs = 420,
  parallax,
  className = "",
  onPetInteract,
  onTreatPhase,
}: PetSpriteProps): JSX.Element {
  const [src, setSrc] = useState(pet.r2Url);
  const [chewSrc, setChewSrc] = useState(pet.chewUrl ?? "");
  const [chewReady, setChewReady] = useState(false);
  const [mood, setMood] = useState<PetMood>("idle");
  const [mouthClosed, setMouthClosed] = useState(false);
  const timersRef = useRef<number[]>([]);

  const clearSequence = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    setSrc(pet.r2Url);
    setChewSrc(pet.chewUrl ?? "");
    setChewReady(false);
  }, [pet.chewUrl, pet.r2Url]);

  useEffect(() => {
    if (!chewSrc) return;
    const img = new Image();
    img.onload = () => setChewReady(true);
    img.onerror = () => setChewReady(false);
    img.src = chewSrc;
  }, [chewSrc]);

  useEffect(() => clearSequence, [clearSequence]);

  const startEatAndSmile = useCallback(
    (delayMs: number) => {
      if (reducedMotion || paused) return;
      clearSequence();

      const queue = (fn: () => void, ms: number): void => {
        const id = window.setTimeout(fn, ms);
        timersRef.current.push(id);
      };

      if (delayMs > 40) {
        setMood("catching");
        setMouthClosed(false);
      }

      // Arrive & Bite -> Close mouth and chew ("nom nom nom")
      queue(() => {
        setMood("chewing");
        setMouthClosed(true);
        onTreatPhase?.(pet, "bite");
      }, delayMs);

      // Rhythmic chewing motion (closed -> brief bite -> closed -> brief bite -> closed swallow)
      queue(() => setMouthClosed(false), delayMs + 240);
      queue(() => setMouthClosed(true), delayMs + 360);
      queue(() => setMouthClosed(false), delayMs + 600);
      queue(() => setMouthClosed(true), delayMs + 720);

      // Finish chewing -> Big happy smile + celebratory leap!
      queue(() => {
        setMouthClosed(false);
        setMood("smiling");
        onTreatPhase?.(pet, "smile");
      }, delayMs + 1020);

      // Return smoothly to ambient idle
      queue(() => {
        setMood("idle");
        setMouthClosed(false);
      }, delayMs + 1880);
    },
    [clearSequence, onTreatPhase, paused, pet, reducedMotion],
  );

  useEffect(() => {
    if (!celebrateSignal || reducedMotion || paused) return;
    startEatAndSmile(arrivalDelayMs);
  }, [arrivalDelayMs, celebrateSignal, paused, reducedMotion, startEatAndSmile]);

  const handleClick = (): void => {
    onPetInteract(pet);
    startEatAndSmile(60);
  };

  const handleHover = (): void => {
    if (reducedMotion || paused || mood !== "idle") return;
    onPetInteract(pet);
  };

  const ambientY =
    pet.kind === "bird" ? [-4, -12, -4] : pet.kind === "rabbit" ? [0, -8, 0] : [0, -5, 0];
  const ambientRotate =
    pet.kind === "bird" ? [-3, 4, -3] : pet.kind === "cat" ? [-2, 2, -2] : [0, 1.5, 0];

  const parallaxX = reducedMotion || paused ? 0 : parallax.x * 12 * pet.depth;
  const parallaxY = reducedMotion || paused ? 0 : parallax.y * 8 * pet.depth;
  const tiltX = reducedMotion || paused ? 0 : -parallax.y * 8;
  const tiltY = reducedMotion || paused ? 0 : parallax.x * 10;

  const sizeStyle = {
    "--pet-m": `${pet.sizePx.mobile}px`,
    "--pet-t": `${pet.sizePx.tablet}px`,
    "--pet-d": `${pet.sizePx.desktop}px`,
  } as CSSProperties;

  const getMotionAnimate = () => {
    if (reducedMotion || paused) {
      return { x: 0, y: 0, rotateX: 0, rotateY: 0, scaleX: 1, scaleY: 1, rotate: 0 };
    }
    if (mood === "catching") {
      return {
        x: parallaxX,
        y: -12,
        scaleX: 0.96,
        scaleY: 1.06,
        rotate: pet.kind === "cat" ? -4 : 4,
        rotateX: tiltX,
        rotateY: tiltY,
      };
    }
    if (mood === "chewing") {
      return {
        x: parallaxX,
        y: [0, 4, -2, 4, -2, 3, 0],
        scaleX: [1, 1.06, 0.97, 1.06, 0.97, 1.04, 1],
        scaleY: [1, 0.93, 1.03, 0.93, 1.03, 0.95, 1],
        rotate: [0, -2.5, 2, -2.5, 2, -1, 0],
        rotateX: tiltX,
        rotateY: tiltY,
      };
    }
    if (mood === "smiling") {
      return {
        x: parallaxX,
        y: [0, 5, -pet.jumpHeightPx, 2, 0],
        scaleX: [1, 1.12, 0.93, 1.07, 1],
        scaleY: [1, 0.88, 1.11, 0.94, 1],
        rotate: [0, -5, 7, -3, 0],
        rotateX: tiltX,
        rotateY: tiltY,
      };
    }
    return {
      x: parallaxX,
      y: ambientY.map((v) => v + parallaxY),
      rotate: ambientRotate,
      rotateX: tiltX,
      rotateY: tiltY,
      scaleX: 1,
      scaleY: 1,
    };
  };

  const getMotionTransition = () => {
    if (mood === "catching") {
      return { duration: 0.25, ease: "easeOut" as const };
    }
    if (mood === "chewing") {
      return { duration: 0.95, ease: "easeInOut" as const };
    }
    if (mood === "smiling") {
      return { duration: 0.78, ease: [0.22, 1, 0.36, 1] as const };
    }
    return {
      y: { duration: pet.kind === "bird" ? 3.2 : 3.8, repeat: Infinity, ease: "easeInOut" as const },
      rotate: { duration: 3.6, repeat: Infinity, ease: "easeInOut" as const },
      x: { type: "spring" as const, stiffness: 120, damping: 18 },
      rotateX: { type: "spring" as const, stiffness: 120, damping: 18 },
      rotateY: { type: "spring" as const, stiffness: 120, damping: 18 },
    };
  };

  const shadowAnimate =
    reducedMotion || paused
      ? { scaleX: 1, opacity: 0.22 }
      : mood === "smiling"
        ? { scaleX: [1, 1.12, 0.62, 1], opacity: [0.28, 0.32, 0.14, 0.28] }
        : mood === "chewing"
          ? { scaleX: [1, 1.05, 0.98, 1.05, 1], opacity: 0.26 }
          : { scaleX: [1, 0.9, 1], opacity: [0.24, 0.18, 0.24] };

  return (
    <div
      className={`${VISIBILITY_CLASSES[pet.visibility]} pointer-events-none select-none ${className}`}
      style={{ perspective: "1000px" }}
      aria-hidden="true"
    >
      <motion.button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={handleClick}
        onMouseEnter={handleHover}
        style={{
          transformStyle: "preserve-3d",
          willChange: "transform",
        }}
        animate={getMotionAnimate()}
        transition={getMotionTransition()}
        className="pointer-events-auto relative flex cursor-pointer flex-col items-center bg-transparent p-0 focus:outline-none"
      >
        <AnimatePresence>
          {(mood === "chewing" || mood === "smiling") && !reducedMotion && !paused ? (
            <motion.span
              key={mood}
              initial={{ opacity: 0, y: 8, scale: 0.7 }}
              animate={{ opacity: 1, y: -4, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.85 }}
              transition={{ duration: 0.22 }}
              className={`pointer-events-none -mb-2 z-10 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow-sm ${
                mood === "chewing"
                  ? "bg-amber-100 text-[#7c3f18] border border-amber-200"
                  : "bg-rose-100 text-rose-700 border border-rose-200"
              }`}
            >
              {mood === "chewing" ? "nom nom!" : "yum! 😊💖"}
            </motion.span>
          ) : null}
        </AnimatePresence>

        <div
          style={sizeStyle}
          className="relative h-[var(--pet-m)] w-[var(--pet-m)] md:h-[var(--pet-t)] md:w-[var(--pet-t)] lg:h-[var(--pet-d)] lg:w-[var(--pet-d)]"
        >
          <img
            src={src}
            alt=""
            aria-hidden="true"
            draggable={false}
            loading={pet.preload ? "eager" : "lazy"}
            decoding="async"
            onError={() => {
              if (src !== pet.fallbackSrc) {
                setSrc(pet.fallbackSrc);
              }
            }}
            className="h-full w-full object-contain drop-shadow-[0_10px_16px_rgba(15,25,35,0.18)]"
          />
          {chewSrc && chewReady ? (
            <img
              src={chewSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              style={{ opacity: mouthClosed ? 1 : 0 }}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_10px_16px_rgba(15,25,35,0.18)] transition-opacity duration-75"
            />
          ) : null}
        </div>

        {/* Dynamic ground shadow that scales down as pet jumps higher */}
        <motion.span
          animate={shadowAnimate}
          transition={
            mood === "smiling"
              ? { duration: 0.78 }
              : mood === "chewing"
                ? { duration: 0.9 }
                : { duration: 3.5, repeat: Infinity, ease: "easeInOut" }
          }
          className="-mt-2 h-2.5 w-12 rounded-full bg-ink/25 blur-[2px]"
        />
      </motion.button>
    </div>
  );
}
