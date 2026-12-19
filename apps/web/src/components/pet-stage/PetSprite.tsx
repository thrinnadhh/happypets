import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/contexts/CartContext";
import { trackEvent } from "@/lib/analytics.js";
import { calculateDiscountedPrice, formatInr } from "@/lib/commerce";
import { PetSpotlight } from "@/lib/petSpotlights";
import { PetManifestEntry } from "./petManifest";

export type PetMood = "idle" | "catching" | "chewing" | "smiling";

interface PetSpriteProps {
  pet: PetManifestEntry;
  paused: boolean;
  reducedMotion: boolean;
  celebrateSignal: number;
  arrivalDelayMs?: number;
  parallax: { x: number; y: number };
  spotlight?: PetSpotlight;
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
  spotlight,
  className = "",
  onPetInteract,
  onTreatPhase,
}: PetSpriteProps): JSX.Element {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [src, setSrc] = useState(spotlight?.mascot_image_url || pet.r2Url);
  const [chewSrc, setChewSrc] = useState(pet.chewUrl ?? "");
  const [chewReady, setChewReady] = useState(false);
  const [foodImgFailed, setFoodImgFailed] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const [addedFood, setAddedFood] = useState(false);
  const [mood, setMood] = useState<PetMood>("idle");
  const [mouthClosed, setMouthClosed] = useState(false);
  const timersRef = useRef<number[]>([]);

  const clearSequence = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    setSrc(spotlight?.mascot_image_url || pet.r2Url);
    setChewSrc(pet.chewUrl ?? "");
    setChewReady(false);
  }, [pet.chewUrl, pet.r2Url, spotlight?.mascot_image_url]);

  useEffect(() => {
    setFoodImgFailed(false);
  }, [spotlight?.food_image_url]);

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

  const handleAddFoodToCart = async (
    event: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>,
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();
    if (!spotlight || addingFood) return;

    if (!spotlight.product_id) {
      const target = spotlight.custom_link_url?.trim() || `/category/${pet.kind}`;
      if (target.startsWith("http")) {
        window.open(target, "_blank", "noopener,noreferrer");
      } else {
        navigate(target);
      }
      return;
    }

    setAddingFood(true);
    try {
      await addToCart(spotlight.product_id, 1);
      if (spotlight.product) {
        const discountedPrice = calculateDiscountedPrice(
          Number(spotlight.product.price_inr ?? 0),
          Number(spotlight.product.discount ?? 0),
        );
        trackEvent("add_to_cart", {
          product_id: spotlight.product_id,
          product_name: spotlight.product.name,
          price: discountedPrice,
          source: "hero_pet_food_plus",
        });
      }
      setAddedFood(true);
      onPetInteract(pet);
      startEatAndSmile(60);
      const resetId = window.setTimeout(() => setAddedFood(false), 1500);
      timersRef.current.push(resetId);
    } finally {
      setAddingFood(false);
    }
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
      x: 0,
      y: 0,
      rotate: 0,
      rotateX: 0,
      rotateY: 0,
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
          : { scaleX: 1, opacity: 0.22 };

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
            className={`h-full w-full object-contain drop-shadow-[0_10px_16px_rgba(15,25,35,0.18)] ${
              pet.id === "golden-retriever" ? "-scale-x-100" : ""
            }`}
          />
          {chewSrc && chewReady ? (
            <img
              src={chewSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              style={{ opacity: mouthClosed ? 1 : 0 }}
              className={`pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_10px_16px_rgba(15,25,35,0.18)] transition-opacity duration-75 ${
                pet.id === "golden-retriever" ? "-scale-x-100" : ""
              }`}
            />
          ) : null}

          {/* Mouth-anchored admin-managed brand food pack (positioned just ahead of the dog's mouth as if about to grab it) */}
          {spotlight?.food_image_url && !foodImgFailed ? (
            <div
              style={{
                left: `${
                  pet.id === "golden-retriever"
                    ? 100 - spotlight.anchor_x - 16
                    : spotlight.anchor_x
                }%`,
                top: `${
                  pet.id === "golden-retriever"
                    ? spotlight.anchor_y + 2
                    : spotlight.anchor_y
                }%`,
                transform: `translate(-50%, -50%) rotate(${
                  pet.id === "golden-retriever"
                    ? -spotlight.food_rotation + 4
                    : spotlight.food_rotation
                }deg) scale(${spotlight.food_scale})`,
                transformOrigin: pet.kind === "bird" ? "top center" : "center center",
              }}
              className={`group/food pointer-events-auto absolute z-20 ${
                pet.zone === "hero-right"
                  ? "w-[38%] max-w-[136px]"
                  : pet.kind === "bird"
                    ? "w-[38%] max-w-[92px]"
                    : "w-[34%] max-w-[92px]"
              }`}
            >
              <motion.div
                role="link"
                tabIndex={0}
                title={
                  spotlight.badge_label ||
                  spotlight.product?.name ||
                  `Shop ${pet.name} favorites`
                }
                onClick={(event) => {
                  event.stopPropagation();
                  const target = spotlight.product_id
                    ? `/product/${spotlight.product_id}`
                    : spotlight.custom_link_url?.trim() || `/category/${pet.kind}`;
                  if (target.startsWith("http")) {
                    window.open(target, "_blank", "noopener,noreferrer");
                  } else {
                    navigate(target);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    const target = spotlight.product_id
                      ? `/product/${spotlight.product_id}`
                      : spotlight.custom_link_url?.trim() || `/category/${pet.kind}`;
                    if (target.startsWith("http")) {
                      window.open(target, "_blank", "noopener,noreferrer");
                    } else {
                      navigate(target);
                    }
                  }
                }}
                animate={
                  reducedMotion || paused
                    ? { rotate: 0, scale: 1 }
                    : mood === "chewing"
                      ? { scale: [1, 0.9, 1.05, 0.92, 1], rotate: [0, -3, 3, -2, 0] }
                      : pet.kind === "bird"
                        ? { rotate: [-4, 4, -4] }
                        : { y: [0, -2, 0] }
                }
                transition={
                  mood === "chewing"
                    ? { duration: 0.9 }
                    : { duration: pet.kind === "bird" ? 2.6 : 3.2, repeat: Infinity, ease: "easeInOut" }
                }
                style={{ transformOrigin: pet.kind === "bird" ? "top center" : "center center" }}
                className="relative cursor-pointer transition-transform hover:scale-105"
              >
                <img
                  src={spotlight.food_image_url}
                  alt={spotlight.badge_label || spotlight.product?.name || `${pet.name} food`}
                  draggable={false}
                  decoding="async"
                  onError={() => setFoodImgFailed(true)}
                  className="h-auto w-full object-contain drop-shadow-[0_8px_14px_rgba(15,25,35,0.24)]"
                />
                {/* Corner + button to add the admin-linked food packet directly to cart */}
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={
                    spotlight.product?.name
                      ? `Add ${spotlight.product.name} to cart`
                      : `Add ${pet.name} food to cart`
                  }
                  title={
                    spotlight.product_id
                      ? `Add ${spotlight.product?.name || "to cart"}`
                      : "Shop this food"
                  }
                  onClick={(event) => void handleAddFoodToCart(event)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      void handleAddFoodToCart(event);
                    }
                  }}
                  className={`absolute left-1/2 top-1/2 z-30 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-base font-black leading-none shadow-md transition-all duration-150 active:scale-90 sm:h-8 sm:w-8 sm:text-lg ${
                    addedFood
                      ? "pointer-events-auto scale-100 border-emerald-500 bg-emerald-500 text-white opacity-100"
                      : addingFood
                        ? "pointer-events-auto scale-100 border-[#38bdf8] bg-white text-[#0f172a] opacity-70"
                        : "pointer-events-none scale-90 border-[#38bdf8] bg-white/95 text-[#0f172a] opacity-0 hover:bg-[#e0f2fe] group-hover/food:pointer-events-auto group-hover/food:scale-100 group-hover/food:opacity-100 group-focus-within/food:pointer-events-auto group-focus-within/food:scale-100 group-focus-within/food:opacity-100"
                  }`}
                >
                  {addedFood ? "✓" : "+"}
                </span>
                {(spotlight.badge_label || spotlight.product?.name) ? (
                  <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-200 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#4c2f1d] opacity-0 shadow-sm transition-opacity duration-200 group-hover/food:opacity-100">
                    {spotlight.badge_label || spotlight.product?.name}
                    {spotlight.product?.price_inr
                      ? ` · ${formatInr(
                          calculateDiscountedPrice(
                            Number(spotlight.product.price_inr),
                            Number(spotlight.product.discount ?? 0),
                          ),
                        )}`
                      : ""}
                  </span>
                ) : null}
              </motion.div>
            </div>
          ) : null}
        </div>
      </motion.button>
    </div>
  );
}
