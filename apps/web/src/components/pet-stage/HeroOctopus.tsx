import { useEffect, useState } from "react";
import { motion } from "framer-motion";

export type OctopusPhase = "idle" | "pointing-toss" | "adjusting-badge" | "adjusting-title";

const OCTOPUS_R2_URL = "https://media.thehappypets.in/mascots/octopus-coral.webp";

export function HeroOctopus({
  onPhaseChange,
}: {
  onPhaseChange?: (phase: OctopusPhase) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<OctopusPhase>("pointing-toss");

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("adjusting-badge"), 2800);
    const t2 = window.setTimeout(() => setPhase("adjusting-title"), 4400);
    const t3 = window.setTimeout(() => setPhase("idle"), 6200);
    const loop = window.setInterval(() => {
      setPhase("adjusting-badge");
      window.setTimeout(() => setPhase("adjusting-title"), 1500);
      window.setTimeout(() => setPhase("idle"), 3200);
    }, 9500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearInterval(loop);
    };
  }, []);

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [onPhaseChange, phase]);

  const animateState =
    phase === "pointing-toss"
      ? { y: [0, 5, 0], rotate: [0, 3, -2, 3, 0], scale: 1.04 }
      : phase === "adjusting-badge"
        ? { x: [0, -6, 2, -4, 0], y: -3, rotate: [-2, -6, 2, -5, 0], scale: 1.02 }
        : phase === "adjusting-title"
          ? { x: [0, -5, 3, -4, 0], y: 3, rotate: [2, 6, -2, 4, 0], scale: 1.02 }
          : { y: [0, -3, 0], x: 0, rotate: 0, scale: 1 };

  return (
    <div
      className="pointer-events-none absolute left-[54%] top-2 z-20 -translate-x-1/2 select-none sm:left-[47%] sm:top-4 md:top-5"
      aria-hidden="true"
    >
      <motion.div
        animate={animateState}
        transition={
          phase === "idle"
            ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
            : { duration: 1.15, ease: "easeInOut" }
        }
        className="relative"
      >
        <img
          src={OCTOPUS_R2_URL}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          className="h-[78px] w-[92px] object-contain sm:h-[112px] sm:w-[134px] md:h-[132px] md:w-[158px]"
        />
      </motion.div>

      {/* Shown once on arrival pointing toward Toss a Treat */}
      {phase === "pointing-toss" && (
        <motion.span
          initial={{ opacity: 0, y: -4, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 text-[9px] font-extrabold text-[#e11d48] shadow-sm sm:text-[10px]"
        >
          Try Toss a Treat ↓
        </motion.span>
      )}
    </div>
  );
}
