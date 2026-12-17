import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { PetManifestEntry } from "./petManifest";

interface PetSpriteProps {
  pet: PetManifestEntry;
  paused: boolean;
  reducedMotion: boolean;
  celebrateSignal: number;
  parallax: { x: number; y: number };
  className?: string;
  onPetInteract: (pet: PetManifestEntry) => void;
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
  parallax,
  className = "",
  onPetInteract,
}: PetSpriteProps): JSX.Element {
  const [src, setSrc] = useState(pet.r2Url);
  const [jumping, setJumping] = useState(false);

  useEffect(() => {
    setSrc(pet.r2Url);
  }, [pet.r2Url]);

  useEffect(() => {
    if (!celebrateSignal || reducedMotion || paused) return;
    setJumping(true);
    const timer = window.setTimeout(() => setJumping(false), 760);
    return () => window.clearTimeout(timer);
  }, [celebrateSignal, paused, reducedMotion]);

  const handleInteract = (): void => {
    if (!reducedMotion && !paused) {
      setJumping(true);
      window.setTimeout(() => setJumping(false), 760);
    }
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
        onClick={handleInteract}
        onMouseEnter={handleInteract}
        style={{
          transformStyle: "preserve-3d",
          willChange: "transform",
        }}
        animate={
          reducedMotion || paused
            ? { x: 0, y: 0, rotateX: 0, rotateY: 0, scaleX: 1, scaleY: 1, rotate: 0 }
            : jumping
              ? {
                  x: parallaxX,
                  y: [0, 4, -pet.jumpHeightPx, 2, 0],
                  scaleX: [1, 1.12, 0.94, 1.06, 1],
                  scaleY: [1, 0.88, 1.1, 0.95, 1],
                  rotate: [0, -4, 6, -3, 0],
                  rotateX: tiltX,
                  rotateY: tiltY,
                }
              : {
                  x: parallaxX,
                  y: ambientY.map((v) => v + parallaxY),
                  rotate: ambientRotate,
                  rotateX: tiltX,
                  rotateY: tiltY,
                  scaleX: 1,
                  scaleY: 1,
                }
        }
        transition={
          jumping
            ? { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
            : {
                y: { duration: pet.kind === "bird" ? 3.2 : 3.8, repeat: Infinity, ease: "easeInOut" },
                rotate: { duration: 3.6, repeat: Infinity, ease: "easeInOut" },
                x: { type: "spring", stiffness: 120, damping: 18 },
                rotateX: { type: "spring", stiffness: 120, damping: 18 },
                rotateY: { type: "spring", stiffness: 120, damping: 18 },
              }
        }
        className="pointer-events-auto relative flex cursor-pointer flex-col items-center bg-transparent p-0 focus:outline-none"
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
          style={{
            width: `${pet.sizePx.desktop}px`,
            height: `${pet.sizePx.desktop}px`,
          }}
          className="h-14 w-14 object-contain drop-shadow-[0_10px_16px_rgba(15,25,35,0.18)] sm:h-16 sm:w-16 lg:h-24 lg:w-24"
        />
        {/* Dynamic ground shadow that scales down as pet jumps higher */}
        <motion.span
          animate={
            jumping && !reducedMotion && !paused
              ? { scaleX: [1, 1.1, 0.65, 1], opacity: [0.28, 0.32, 0.14, 0.28] }
              : { scaleX: [1, 0.9, 1], opacity: [0.24, 0.18, 0.24] }
          }
          transition={
            jumping
              ? { duration: 0.72 }
              : { duration: 3.5, repeat: Infinity, ease: "easeInOut" }
          }
          className="-mt-2 h-2.5 w-12 rounded-full bg-ink/25 blur-[2px]"
        />
      </motion.button>
    </div>
  );
}
