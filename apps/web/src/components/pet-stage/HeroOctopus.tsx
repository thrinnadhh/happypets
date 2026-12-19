import { useEffect, useState } from "react";
import { motion } from "framer-motion";

export type OctopusPhase = "idle" | "pointing-toss" | "adjusting-badge" | "adjusting-title";

export function HeroOctopus({
  onPhaseChange,
}: {
  onPhaseChange?: (phase: OctopusPhase) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<OctopusPhase>("pointing-toss");

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("adjusting-badge"), 2600);
    const t2 = window.setTimeout(() => setPhase("adjusting-title"), 4200);
    const t3 = window.setTimeout(() => setPhase("idle"), 6000);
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

  // Eye pupil offsets synced directly to where the tentacles are looking/working
  const eyeOffset =
    phase === "pointing-toss"
      ? { x: -1, y: 4 }
      : phase === "adjusting-badge"
        ? { x: -4.5, y: -1.5 }
        : phase === "adjusting-title"
          ? { x: -4.5, y: 1.5 }
          : { x: 0, y: 0.5 };

  return (
    <div
      className="pointer-events-none absolute left-[53%] top-2 z-20 -translate-x-1/2 select-none sm:left-[47%] sm:top-4 md:top-6"
      aria-hidden="true"
    >
      <motion.svg
        viewBox="0 0 120 120"
        className="h-[74px] w-[74px] sm:h-[108px] sm:w-[108px] md:h-[126px] md:w-[126px]"
        animate={phase === "idle" ? { y: [0, -3, 0] } : { y: 0 }}
        transition={
          phase === "idle"
            ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
            : { duration: 0.25 }
        }
      >
        <defs>
          <radialGradient id="octoHeadGrad" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="55%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#e11d48" />
          </radialGradient>
        </defs>

        {/* Left upper tentacle — reaches toward "TREATS, TOYS & JOY" badge */}
        <motion.path
          d="M 38 66 Q 18 58 8 44"
          fill="none"
          stroke="#fb7185"
          strokeWidth="9"
          strokeLinecap="round"
          animate={
            phase === "adjusting-badge"
              ? { rotate: [0, -10, 6, -8, 0] }
              : { rotate: [0, -3, 0] }
          }
          style={{ transformOrigin: "38px 66px" }}
          transition={{ duration: phase === "adjusting-badge" ? 1.1 : 3.2, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Left lower tentacle — reaches toward "Every Treat, Pure Joy!" */}
        <motion.path
          d="M 40 74 Q 18 76 10 92"
          fill="none"
          stroke="#f43f5e"
          strokeWidth="9"
          strokeLinecap="round"
          animate={
            phase === "adjusting-title"
              ? { rotate: [0, 10, -7, 8, 0] }
              : { rotate: [0, 4, 0] }
          }
          style={{ transformOrigin: "40px 74px" }}
          transition={{ duration: phase === "adjusting-title" ? 1.0 : 3.6, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Center-bottom pointing tentacle — points down toward "Toss a Treat" ONCE on arrival */}
        <motion.path
          d="M 58 78 Q 56 96 52 112"
          fill="none"
          stroke="#e11d48"
          strokeWidth="9.5"
          strokeLinecap="round"
          animate={
            phase === "pointing-toss"
              ? { scaleY: [1, 1.18, 1.08, 1.18, 1], rotate: [0, 4, -2, 4, 0] }
              : { scaleY: 1, rotate: [0, -4, 0] }
          }
          style={{ transformOrigin: "58px 78px" }}
          transition={{ duration: phase === "pointing-toss" ? 1.2 : 3.5, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Right tentacles */}
        <motion.path
          d="M 76 74 Q 96 80 104 94"
          fill="none"
          stroke="#fb7185"
          strokeWidth="9"
          strokeLinecap="round"
          animate={{ rotate: [0, -5, 0] }}
          style={{ transformOrigin: "76px 74px" }}
          transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.path
          d="M 80 64 Q 100 58 108 46"
          fill="none"
          stroke="#f43f5e"
          strokeWidth="8.5"
          strokeLinecap="round"
          animate={{ rotate: [0, 6, 0] }}
          style={{ transformOrigin: "80px 64px" }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Octopus head */}
        <ellipse cx="60" cy="48" rx="30" ry="27" fill="url(#octoHeadGrad)" />
        {/* Soft glossy highlight */}
        <ellipse cx="49" cy="34" rx="9" ry="5.5" fill="rgba(255,255,255,0.42)" transform="rotate(-18 49 34)" />

        {/* Left & Right rosy cheeks */}
        <ellipse cx="41" cy="56" rx="5" ry="3" fill="rgba(255,228,230,0.65)" />
        <ellipse cx="79" cy="56" rx="5" ry="3" fill="rgba(255,228,230,0.65)" />

        {/* Left Eye (sclera + synced tracking pupil) */}
        <circle cx="48" cy="49" r="8.2" fill="#ffffff" />
        <motion.g
          animate={{ x: eyeOffset.x, y: eyeOffset.y }}
          transition={{ type: "spring", stiffness: 280, damping: 20 }}
        >
          <circle cx="48" cy="49" r="4.3" fill="#1e293b" />
          <circle cx="46.5" cy="47.2" r="1.5" fill="#ffffff" />
        </motion.g>

        {/* Right Eye (sclera + synced tracking pupil) */}
        <circle cx="72" cy="49" r="8.2" fill="#ffffff" />
        <motion.g
          animate={{ x: eyeOffset.x, y: eyeOffset.y }}
          transition={{ type: "spring", stiffness: 280, damping: 20 }}
        >
          <circle cx="72" cy="49" r="4.3" fill="#1e293b" />
          <circle cx="70.5" cy="47.2" r="1.5" fill="#ffffff" />
        </motion.g>

        {/* Cute smile */}
        <path
          d="M 55 59 Q 60 64 65 59"
          fill="none"
          stroke="#881337"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Tiny pointer cue pill shown ONLY once on arrival when pointing to Toss a Treat */}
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
