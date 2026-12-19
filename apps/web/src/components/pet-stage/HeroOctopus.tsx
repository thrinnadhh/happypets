import { useEffect, useState } from "react";
import { motion } from "framer-motion";

export type OctopusPhase = "idle" | "pointing-toss" | "adjusting-badge" | "adjusting-title";

const OCTOPUS_R2_URL = "https://media.thehappypets.in/mascots/octopus-coral.webp";

export function HeroOctopus({
  onPhaseChange,
  onTossTreat,
}: {
  onPhaseChange?: (phase: OctopusPhase) => void;
  onTossTreat?: () => void;
}): JSX.Element {
  const [phase, setPhase] = useState<OctopusPhase>("pointing-toss");

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("adjusting-badge"), 3000);
    const t2 = window.setTimeout(() => setPhase("adjusting-title"), 4800);
    const t3 = window.setTimeout(() => setPhase("idle"), 6800);
    const loop = window.setInterval(() => {
      setPhase("adjusting-badge");
      window.setTimeout(() => setPhase("adjusting-title"), 1600);
      window.setTimeout(() => setPhase("idle"), 3400);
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
    >
      {/* Extended reaching tentacles layered organically behind the octopus body */}
      <svg
        viewBox="0 0 280 260"
        className="pointer-events-none absolute -left-[108px] -top-4 h-[210px] w-[240px] overflow-visible sm:-left-[155px] sm:-top-6 sm:h-[290px] sm:w-[340px] md:-left-[190px] md:h-[340px] md:w-[400px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tentGrad" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f58a6d" />
            <stop offset="100%" stopColor="#d96b54" />
          </linearGradient>
        </defs>

        {/* Long upper-left tentacle reaching to rearrange "TREATS, TOYS & JOY" */}
        <motion.path
          d="M 162 72 Q 112 42 26 42"
          fill="none"
          stroke="url(#tentGrad)"
          strokeWidth="11"
          strokeLinecap="round"
          initial={{ pathLength: 0.35, opacity: 0.7 }}
          animate={
            phase === "adjusting-badge"
              ? { pathLength: [0.55, 1, 0.85, 1], opacity: 1, y: [0, -5, 4, 0] }
              : { pathLength: 0.42, opacity: 0.35, y: 0 }
          }
          transition={{ duration: phase === "adjusting-badge" ? 1.1 : 0.4, ease: "easeInOut" }}
        />

        {/* Long lower-left tentacle reaching to rearrange "Every Treat, Pure Joy!" */}
        <motion.path
          d="M 160 88 Q 108 100 18 108"
          fill="none"
          stroke="url(#tentGrad)"
          strokeWidth="11"
          strokeLinecap="round"
          initial={{ pathLength: 0.3, opacity: 0.7 }}
          animate={
            phase === "adjusting-title"
              ? { pathLength: [0.5, 1, 0.88, 1], opacity: 1, y: [0, 6, -4, 0] }
              : { pathLength: 0.38, opacity: 0.32, y: 0 }
          }
          transition={{ duration: phase === "adjusting-title" ? 1.1 : 0.4, ease: "easeInOut" }}
        />

        {/* Long downward tentacle pointing directly at "Toss a Treat" on arrival */}
        <motion.path
          d="M 155 96 Q 148 165 138 240"
          fill="none"
          stroke="#e16e58"
          strokeWidth="11.5"
          strokeLinecap="round"
          initial={{ pathLength: 0.2, opacity: 0 }}
          animate={
            phase === "pointing-toss"
              ? { pathLength: [0.3, 1, 0.92, 1], opacity: 0.95 }
              : { pathLength: 0.25, opacity: 0 }
          }
          transition={{ duration: phase === "pointing-toss" ? 1.2 : 0.35, ease: "easeInOut" }}
        />
      </svg>

      {/* Main coral-orange octopus illustration (clickable to Toss a Treat!) */}
      <motion.button
        type="button"
        onClick={onTossTreat}
        title="Tap to Toss a Treat!"
        aria-label="Tap octopus to toss a treat"
        animate={animateState}
        whileTap={{ scale: 0.92 }}
        transition={
          phase === "idle"
            ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
            : { duration: 1.15, ease: "easeInOut" }
        }
        className="pointer-events-auto relative cursor-pointer border-0 bg-transparent p-0 focus:outline-none"
      >
        <img
          src={OCTOPUS_R2_URL}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          className="h-[78px] w-[92px] object-contain sm:h-[112px] sm:w-[134px] md:h-[132px] md:w-[158px]"
        />
      </motion.button>

      {/* Shown once on arrival pointing toward Toss a Treat */}
      {phase === "pointing-toss" && (
        <motion.span
          initial={{ opacity: 0, y: -4, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 text-[9px] font-extrabold text-[#e11d48] shadow-sm sm:text-[10px]"
        >
          Try Toss a Treat ↓
        </motion.span>
      )}
    </div>
  );
}
