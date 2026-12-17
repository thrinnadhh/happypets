import { AnimatePresence, motion } from "framer-motion";
import { TreatParticleKind } from "./petManifest";

export interface ActiveParticle {
  id: string;
  kind: TreatParticleKind;
  xPercent: number;
  yPercent: number;
  dx: number;
  dy: number;
  rotate: number;
}

const PARTICLE_EMOJI: Record<TreatParticleKind, string> = {
  bone: "🦴",
  fish: "🐟",
  carrot: "🥕",
  seed: "🌻",
  paw: "🐾",
  note: "🎵",
  sparkle: "✨",
  heart: "💖",
  crumb: "🍪",
  yum: "😋",
};

export const MAX_ACTIVE_PARTICLES = 24;

export function TreatParticles({
  particles,
  reducedMotion,
}: {
  particles: ActiveParticle[];
  reducedMotion: boolean;
}): JSX.Element | null {
  if (reducedMotion || !particles.length) {
    return null;
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {particles.map((particle) => (
          <motion.span
            key={particle.id}
            initial={{ opacity: 0, scale: 0.5, x: 0, y: 0, rotate: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0.6, 1.25, 1, 0.7],
              x: particle.dx,
              y: particle.dy,
              rotate: particle.rotate,
            }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            style={{
              left: `${particle.xPercent}%`,
              top: `${particle.yPercent}%`,
              willChange: "transform, opacity",
            }}
            className="absolute select-none text-xl drop-shadow-sm"
          >
            {PARTICLE_EMOJI[particle.kind]}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}
