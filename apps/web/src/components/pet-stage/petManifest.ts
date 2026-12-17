export type PetKind = "dog" | "cat" | "rabbit" | "bird" | "hamster" | "fish";
export type TreatParticleKind = "bone" | "fish" | "carrot" | "seed" | "paw" | "note" | "sparkle" | "heart" | "crumb" | "yum";

export interface PetManifestEntry {
  id: string;
  spotlightSlotKey?: string;
  name: string;
  kind: PetKind;
  r2Path: string;
  r2Url: string;
  chewUrl?: string;
  fallbackSrc: string;
  favoriteTreat: TreatParticleKind;
  secondaryParticle: TreatParticleKind;
  zone: "hero-right" | "hero-left" | "hero-top-left" | "hero-top-right" | "hero-bottom-right" | "edge-left" | "edge-right" | "lower-left" | "lower-right";
  depth: number;
  sizePx: { mobile: number; tablet: number; desktop: number };
  preload: boolean;
  visibility: "all" | "tablet-up" | "desktop-only";
  jumpHeightPx: number;
}

const R2_BASE = (import.meta.env.VITE_R2_PUBLIC_BASE_URL || "https://media.thehappypets.in").replace(/\/+$/, "");

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

const FALLBACK_ART = {
  golden: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="64" cy="86" rx="34" ry="26" fill="#f5b841"/>
      <circle cx="64" cy="52" r="28" fill="#f8c85c"/>
      <ellipse cx="38" cy="50" rx="10" ry="18" transform="rotate(-14 38 50)" fill="#d89216"/>
      <ellipse cx="90" cy="50" rx="10" ry="18" transform="rotate(14 90 50)" fill="#d89216"/>
      <circle cx="53" cy="48" r="4" fill="#1f2937"/>
      <circle cx="75" cy="48" r="4" fill="#1f2937"/>
      <circle cx="54.5" cy="46.5" r="1.4" fill="#ffffff"/>
      <circle cx="76.5" cy="46.5" r="1.4" fill="#ffffff"/>
      <ellipse cx="64" cy="58" rx="12" ry="9" fill="#fde3a7"/>
      <ellipse cx="64" cy="55" rx="5" ry="3.8" fill="#1f2937"/>
      <path d="M59 61 Q64 68 69 61" fill="#fb7185"/>
      <rect x="46" y="75" width="36" height="7" rx="3.5" fill="#00a8a8"/>
      <circle cx="64" cy="83" r="4" fill="#facc15"/>
    </svg>
  `),
  corgi: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="64" cy="88" rx="32" ry="22" fill="#e98039"/>
      <ellipse cx="64" cy="92" rx="20" ry="15" fill="#fff7ed"/>
      <polygon points="38,44 46,16 58,38" fill="#e98039"/>
      <polygon points="90,44 82,16 70,38" fill="#e98039"/>
      <polygon points="43,40 48,22 55,36" fill="#fda4af"/>
      <polygon points="85,40 80,22 73,36" fill="#fda4af"/>
      <circle cx="64" cy="54" r="26" fill="#f39449"/>
      <ellipse cx="64" cy="61" rx="16" ry="14" fill="#ffffff"/>
      <circle cx="54" cy="50" r="3.8" fill="#1f2937"/>
      <circle cx="74" cy="50" r="3.8" fill="#1f2937"/>
      <ellipse cx="64" cy="57" rx="4.5" ry="3.5" fill="#1f2937"/>
      <path d="M60 63 Q64 69 68 63" fill="#fb7185"/>
    </svg>
  `),
  tabby: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="64" cy="88" rx="28" ry="23" fill="#fb923c"/>
      <path d="M88 94 Q110 82 104 62" fill="none" stroke="#ea580c" stroke-width="8" stroke-linecap="round"/>
      <polygon points="38,48 42,20 58,36" fill="#fb923c"/>
      <polygon points="90,48 86,20 70,36" fill="#fb923c"/>
      <circle cx="64" cy="54" r="25" fill="#fdba74"/>
      <path d="M56 32 L64 41 L72 32" fill="none" stroke="#c2410c" stroke-width="3" stroke-linecap="round"/>
      <circle cx="54" cy="52" r="4" fill="#14532d"/>
      <circle cx="74" cy="52" r="4" fill="#14532d"/>
      <polygon points="61,58 67,58 64,62" fill="#f43f5e"/>
      <path d="M36 58 L48 56 M36 63 L48 61 M92 58 L80 56 M92 63 L80 61" stroke="#7c2d12" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `),
  bunny: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="52" cy="28" rx="9" ry="24" transform="rotate(-8 52 28)" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
      <ellipse cx="76" cy="28" rx="9" ry="24" transform="rotate(8 76 28)" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
      <ellipse cx="52" cy="29" rx="4.5" ry="16" transform="rotate(-8 52 29)" fill="#fbcfe8"/>
      <ellipse cx="76" cy="29" rx="4.5" ry="16" transform="rotate(8 76 29)" fill="#fbcfe8"/>
      <ellipse cx="64" cy="88" rx="28" ry="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
      <circle cx="64" cy="58" r="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
      <circle cx="54" cy="55" r="3.6" fill="#1f2937"/>
      <circle cx="74" cy="55" r="3.6" fill="#1f2937"/>
      <circle cx="48" cy="62" r="4.5" fill="#fbcfe8"/>
      <circle cx="80" cy="62" r="4.5" fill="#fbcfe8"/>
      <ellipse cx="64" cy="60" rx="4" ry="3" fill="#f472b6"/>
    </svg>
  `),
  parakeet: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="64" cy="70" rx="24" ry="30" fill="#22c55e"/>
      <ellipse cx="64" cy="52" rx="18" ry="18" fill="#fde047"/>
      <ellipse cx="44" cy="72" rx="10" ry="20" transform="rotate(18 44 72)" fill="#16a34a"/>
      <ellipse cx="84" cy="72" rx="10" ry="20" transform="rotate(-18 84 72)" fill="#16a34a"/>
      <circle cx="57" cy="48" r="3.4" fill="#0f172a"/>
      <circle cx="71" cy="48" r="3.4" fill="#0f172a"/>
      <polygon points="60,54 68,54 64,61" fill="#f97316"/>
    </svg>
  `),
  bluebird: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <ellipse cx="64" cy="68" rx="26" ry="24" fill="#0ea5e9"/>
      <ellipse cx="64" cy="76" rx="16" ry="14" fill="#fed7aa"/>
      <ellipse cx="40" cy="66" rx="11" ry="16" transform="rotate(20 40 66)" fill="#0284c7"/>
      <ellipse cx="88" cy="66" rx="11" ry="16" transform="rotate(-20 88 66)" fill="#0284c7"/>
      <circle cx="56" cy="54" r="3.4" fill="#0f172a"/>
      <circle cx="72" cy="54" r="3.4" fill="#0f172a"/>
      <polygon points="60,59 68,59 64,65" fill="#f59e0b"/>
    </svg>
  `),
  hamster: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <circle cx="42" cy="42" r="10" fill="#f59e0b"/>
      <circle cx="86" cy="42" r="10" fill="#f59e0b"/>
      <ellipse cx="64" cy="74" rx="32" ry="30" fill="#fbbf24"/>
      <ellipse cx="64" cy="84" rx="22" ry="18" fill="#fef3c7"/>
      <circle cx="52" cy="64" r="3.8" fill="#1f2937"/>
      <circle cx="76" cy="64" r="3.8" fill="#1f2937"/>
      <circle cx="44" cy="72" r="5" fill="#fda4af"/>
      <circle cx="84" cy="72" r="5" fill="#fda4af"/>
      <ellipse cx="64" cy="70" rx="4" ry="3" fill="#fb7185"/>
    </svg>
  `),
  goldfish: svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <polygon points="90,64 116,44 112,64 116,84" fill="#fb923c"/>
      <ellipse cx="60" cy="64" rx="34" ry="22" fill="#f97316"/>
      <ellipse cx="56" cy="68" rx="20" ry="12" fill="#fdba74"/>
      <circle cx="40" cy="58" r="4.5" fill="#ffffff"/>
      <circle cx="39" cy="58" r="2.2" fill="#0f172a"/>
      <circle cx="20" cy="46" r="4" fill="#99fffd" opacity="0.8"/>
      <circle cx="14" cy="34" r="3" fill="#99fffd" opacity="0.7"/>
    </svg>
  `),
};

export const PET_MANIFEST: PetManifestEntry[] = [
  {
    id: "golden-retriever",
    spotlightSlotKey: "hero_dog",
    name: "Golden Retriever",
    kind: "dog",
    r2Path: "mascots/dog-golden.webp",
    r2Url: `${R2_BASE}/mascots/dog-golden.webp`,
    chewUrl: `${R2_BASE}/mascots/dog-golden-chew.webp`,
    fallbackSrc: FALLBACK_ART.golden,
    favoriteTreat: "bone",
    secondaryParticle: "paw",
    zone: "hero-right",
    depth: 1.15,
    sizePx: { mobile: 86, tablet: 136, desktop: 184 },
    preload: true,
    visibility: "all",
    jumpHeightPx: 42,
  },
  {
    id: "orange-tabby",
    spotlightSlotKey: "hero_cat",
    name: "Orange Tabby",
    kind: "cat",
    r2Path: "mascots/cat-tabby.webp",
    r2Url: `${R2_BASE}/mascots/cat-tabby.webp`,
    chewUrl: `${R2_BASE}/mascots/cat-tabby-chew.webp`,
    fallbackSrc: FALLBACK_ART.tabby,
    favoriteTreat: "fish",
    secondaryParticle: "heart",
    zone: "hero-left",
    depth: 1.0,
    sizePx: { mobile: 66, tablet: 92, desktop: 116 },
    preload: true,
    visibility: "all",
    jumpHeightPx: 34,
  },
  {
    id: "parakeet",
    spotlightSlotKey: "hero_bird",
    name: "Parakeet",
    kind: "bird",
    r2Path: "mascots/bird-parakeet.webp",
    r2Url: `${R2_BASE}/mascots/bird-parakeet.webp`,
    chewUrl: `${R2_BASE}/mascots/bird-parakeet-chew.webp`,
    fallbackSrc: FALLBACK_ART.parakeet,
    favoriteTreat: "note",
    secondaryParticle: "sparkle",
    zone: "hero-top-right",
    depth: 1.25,
    sizePx: { mobile: 54, tablet: 74, desktop: 90 },
    preload: true,
    visibility: "all",
    jumpHeightPx: 26,
  },
  {
    id: "bluebird",
    name: "Bluebird",
    kind: "bird",
    r2Path: "mascots/bird-bluebird.webp",
    r2Url: `${R2_BASE}/mascots/bird-bluebird.webp`,
    fallbackSrc: FALLBACK_ART.bluebird,
    favoriteTreat: "note",
    secondaryParticle: "sparkle",
    zone: "edge-right",
    depth: 0.9,
    sizePx: { mobile: 44, tablet: 56, desktop: 66 },
    preload: false,
    visibility: "desktop-only",
    jumpHeightPx: 24,
  },
  {
    id: "fluffy-bunny",
    spotlightSlotKey: "section_rabbit",
    name: "Fluffy Bunny",
    kind: "rabbit",
    r2Path: "mascots/rabbit-bunny.webp",
    r2Url: `${R2_BASE}/mascots/rabbit-bunny.webp`,
    fallbackSrc: FALLBACK_ART.bunny,
    favoriteTreat: "carrot",
    secondaryParticle: "sparkle",
    zone: "edge-right",
    depth: 1.05,
    sizePx: { mobile: 54, tablet: 72, desktop: 88 },
    preload: false,
    visibility: "tablet-up",
    jumpHeightPx: 40,
  },
  {
    id: "corgi",
    spotlightSlotKey: "hero_corgi",
    name: "Happy Corgi",
    kind: "dog",
    r2Path: "mascots/dog-corgi.webp",
    r2Url: `${R2_BASE}/mascots/dog-corgi.webp`,
    chewUrl: `${R2_BASE}/mascots/dog-corgi-chew.webp`,
    fallbackSrc: FALLBACK_ART.corgi,
    favoriteTreat: "bone",
    secondaryParticle: "paw",
    zone: "hero-bottom-right",
    depth: 1.1,
    sizePx: { mobile: 64, tablet: 96, desktop: 124 },
    preload: true,
    visibility: "tablet-up",
    jumpHeightPx: 36,
  },
  {
    id: "bonus-hamster",
    spotlightSlotKey: "section_hamster",
    name: "Cheeky Hamster",
    kind: "hamster",
    r2Path: "mascots/small-hamster.webp",
    r2Url: `${R2_BASE}/mascots/small-hamster.webp`,
    fallbackSrc: FALLBACK_ART.hamster,
    favoriteTreat: "seed",
    secondaryParticle: "heart",
    zone: "lower-left",
    depth: 0.85,
    sizePx: { mobile: 48, tablet: 60, desktop: 74 },
    preload: false,
    visibility: "desktop-only",
    jumpHeightPx: 28,
  },
  {
    id: "bonus-goldfish",
    name: "Bubbles Goldfish",
    kind: "fish",
    r2Path: "mascots/small-goldfish.webp",
    r2Url: `${R2_BASE}/mascots/small-goldfish.webp`,
    fallbackSrc: FALLBACK_ART.goldfish,
    favoriteTreat: "sparkle",
    secondaryParticle: "heart",
    zone: "lower-right",
    depth: 0.85,
    sizePx: { mobile: 48, tablet: 60, desktop: 74 },
    preload: false,
    visibility: "desktop-only",
    jumpHeightPx: 24,
  },
];
