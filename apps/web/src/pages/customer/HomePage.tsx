import { FormEvent, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { HeroPetOverlay, HomepagePetStage, WalkingPetTreatsStrip } from "@/components/pet-stage/HomepagePetStage";
import { HeroOctopus, type OctopusPhase } from "@/components/pet-stage/HeroOctopus";
import { ProductCard } from "@/components/products/ProductCard";
import { useCatalog } from "@/contexts/CatalogContext";
import { usePetProfile } from "@/contexts/PetProfileContext";
import { fetchPublicCompanies } from "@/lib/careHub";
import type { Company } from "@/types";
import {
  getCategoryLabel,
  getCategoryPath,
  productCategories,
  sortProductsByPosition,
} from "@/data/catalog";
import { calculateDiscountedPrice, formatInr } from "@/lib/commerce";
import { fetchBannersFromSupabase } from "@/lib/supabase";
import { Banner, Product, ProductCategory } from "@/types";

const categoryEmojis: Record<string, string> = {
  Dog: "🐕", Cat: "🐱", Treats: "🦴", Fish: "🐠", Hamster: "🐹", Rabbit: "🐰", Birds: "🦜",
};

const categoryColors: Record<string, string> = {
  Dog:     "from-amber-100 to-amber-50 border-amber-200",
  Cat:     "from-purple-100 to-purple-50 border-purple-200",
  Treats:  "from-rose-100 to-rose-50 border-rose-200",
  Fish:    "from-cyan-100 to-cyan-50 border-cyan-200",
  Hamster: "from-orange-100 to-orange-50 border-orange-200",
  Rabbit:  "from-pink-100 to-pink-50 border-pink-200",
  Birds:   "from-green-100 to-green-50 border-green-200",
};

function ProductRail({
  title,
  emoji,
  description,
  products,
  cta,
}: {
  title: string;
  emoji?: string;
  description?: string;
  products: Product[];
  cta?: JSX.Element;
}): JSX.Element {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      className="card p-3.5 sm:p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3 md:gap-4 md:pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {emoji && <span className="text-xl md:text-2xl">{emoji}</span>}
            <h2 className="truncate text-lg font-extrabold text-ink md:text-xl">{title}</h2>
          </div>
          {description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-muted md:mt-1 md:line-clamp-none md:text-sm">{description}</p>
          )}
        </div>
        <div className="shrink-0">{cta}</div>
      </div>

      {products.length ? (
        <div className="mt-3 flex items-stretch snap-x snap-mandatory gap-3 overflow-x-auto pb-1 no-scrollbar md:mt-4 md:pb-2">
          {products.map((product, idx) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.28, delay: Math.min(idx, 5) * 0.045, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-[46%] min-w-[158px] max-w-[188px] shrink-0 snap-start md:block md:w-auto md:min-w-[220px] md:max-w-[220px]"
            >
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-brand-50/30 px-6 py-8 text-center text-sm text-muted">
          Products will appear here when added.
        </div>
      )}
    </motion.section>
  );
}

function CategoryChips(): JSX.Element {
  return (
    <section>
      <h2 className="mb-2.5 text-base font-bold text-ink md:mb-3">Shop by Pet</h2>
      <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-6 sm:gap-3 sm:overflow-visible">
        {productCategories.map((cat) => (
          <Link
            key={cat}
            to={getCategoryPath(cat)}
            className={`flex w-[98px] shrink-0 snap-start flex-col items-center justify-center gap-1.5 rounded-xl border bg-gradient-to-b p-2.5 text-center transition active:scale-95 sm:w-auto sm:gap-2 sm:p-4 sm:hover:-translate-y-1 sm:hover:shadow-card ${
              categoryColors[cat] ?? "from-gray-100 to-gray-50 border-gray-200"
            }`}
          >
            <span className="text-2xl sm:text-3xl">{categoryEmojis[cat] ?? "🐾"}</span>
            <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-ink sm:text-xs">{getCategoryLabel(cat)}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function BannerSlider({
  banners,
  tossTrigger,
  onTossTreat,
}: {
  banners: Banner[];
  tossTrigger: number;
  onTossTreat: () => void;
}): JSX.Element {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [octoPhase, setOctoPhase] = useState<OctopusPhase>("adjusting-title");

  useEffect(() => {
    const loop = window.setInterval(() => {
      setOctoPhase("adjusting-badge");
      window.setTimeout(() => setOctoPhase("adjusting-title"), 1200);
      window.setTimeout(() => setOctoPhase("idle"), 2800);
    }, 6500);
    return () => window.clearInterval(loop);
  }, []);

  useEffect(() => {
    if (!banners.length) { setActiveIndex(0); return; }
    setActiveIndex((c) => (c >= banners.length ? 0 : c));
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    const timer = window.setInterval(
      () => setActiveIndex((c) => (c + 1) % banners.length),
      4200,
    );
    return () => window.clearInterval(timer);
  }, [banners.length, paused]);

  if (!banners.length) {
    return (
      <section
        className="relative mb-3 overflow-visible rounded-3xl border border-[#f2e2cf] shadow-sm"
        style={{ background: "linear-gradient(135deg, #fdf7ed 0%, #fcecd9 60%, #fbe4cd 100%)" }}
      >
        {/* Organic pastel background shapes matching the reference illustration */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
          <div className="absolute -top-16 right-[14%] h-72 w-72 rounded-full bg-[#f6c978]/55 sm:h-96 sm:w-96" />
          <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full bg-[#f48668]/80 sm:h-80 sm:w-80" />
          <div className="absolute -bottom-20 right-[4%] h-56 w-72 rounded-[48%] bg-[#8acbc8]/75 sm:h-64 sm:w-80" />
        </div>

        <div className="relative z-10 flex min-h-[268px] items-center px-4 pb-14 pt-6 sm:h-[360px] sm:px-12 sm:pb-8 sm:pt-0 md:h-[430px] md:pl-20">
          <div className="max-w-[60%] sm:max-w-lg">
            {/* Octopus perched right above "Every Treat, Pure Joy!" gently arranging it */}
            <div className="relative mb-0 flex items-end gap-2">
              <motion.span
                animate={
                  octoPhase === "adjusting-badge"
                    ? { rotate: [-1.5, 1.5, -1, 0], x: [0, 3, -2, 0] }
                    : { rotate: 0, x: 0 }
                }
                transition={{ duration: 0.9, ease: "easeInOut" }}
                className="inline-block rounded-full bg-[#f48668]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#b84c32] sm:px-3.5 sm:text-xs"
              >
                🐾 Treats, Toys &amp; Joy
              </motion.span>
            </div>
            <div className="relative mt-2 pt-9 sm:mt-3 sm:pt-12">
              <motion.button
                type="button"
                onClick={onTossTreat}
                title="Tap to Toss a Treat!"
                aria-label="Tap octopus to toss a treat"
                initial={{ y: -8, opacity: 0 }}
                animate={{
                  y: octoPhase === "adjusting-title" ? [0, 4, -2, 3, 0] : [0, -2, 0],
                  rotate: octoPhase === "adjusting-title" ? [-4, 4, -3, 3, 0] : 0,
                  opacity: 1,
                }}
                whileTap={{ scale: 0.92 }}
                transition={{
                  duration: octoPhase === "adjusting-title" ? 1.1 : 3.2,
                  repeat: octoPhase === "adjusting-title" ? 0 : Infinity,
                  ease: "easeInOut",
                }}
                className="pointer-events-auto absolute -top-2 left-8 z-20 cursor-pointer border-0 bg-transparent p-0 focus:outline-none sm:-top-3 sm:left-16"
              >
                <img
                  src="https://media.thehappypets.in/mascots/octopus-coral.webp"
                  alt=""
                  draggable={false}
                  loading="eager"
                  decoding="async"
                  className="h-[58px] w-[70px] object-contain sm:h-[78px] sm:w-[94px] md:h-[88px] md:w-[106px]"
                />
              </motion.button>
              <motion.h1
                animate={
                  octoPhase === "adjusting-title"
                    ? { y: [0, -2, 2, 0], rotate: [0, -1, 1, 0] }
                    : { y: 0, rotate: 0 }
                }
                transition={{ duration: 0.95, ease: "easeInOut" }}
                className="text-[clamp(1.6rem,6.6vw,3.75rem)] font-extrabold leading-[1.08] tracking-tight text-[#4c2f1d]"
              >
                Every Treat,{" "}
                <span className="block">Pure Joy! 🐾</span>
              </motion.h1>
            </div>
            <p className="mt-2 max-w-md text-xs font-medium leading-relaxed text-[#6e4e3a] sm:mt-3 sm:text-base md:text-lg">
              Wholesome snacks, toys &amp; care for your best friends.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-3">
              <Link
                to="/category/treats"
                className="inline-flex min-h-[40px] items-center rounded-full bg-[#f48668] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:scale-105 hover:bg-[#e57355] active:scale-95 sm:min-h-0 sm:px-6 sm:py-2.5 sm:text-sm"
              >
                Shop Treats
              </Link>
              <Link
                to="/category/dog"
                className="inline-flex min-h-[40px] items-center rounded-full border-2 border-[#d9b89c] bg-white/90 px-4 py-2 text-xs font-bold text-[#4c2f1d] transition hover:bg-white active:scale-95 sm:min-h-0 sm:px-6 sm:py-2.5 sm:text-sm"
              >
                Explore Toys
              </Link>
            </div>
          </div>
        </div>
        <HeroPetOverlay tossTrigger={tossTrigger} onTossTreat={onTossTreat} />
      </section>
    );
  }

  const activeBanner = banners[activeIndex];
  return (
    <section
      className="relative mb-3 overflow-visible rounded-2xl shadow-card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="overflow-hidden rounded-2xl">
        <AnimatePresence mode="wait">
          <motion.img
            key={activeBanner.id}
            src={activeBanner.imageUrl}
            alt={`Banner ${activeBanner.position}`}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.5 }}
            className="h-[220px] w-full object-cover sm:h-[280px] md:h-[420px]"
          />
        </AnimatePresence>
      </div>
      {banners.length > 1 && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex gap-2 z-20">
          {banners.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={`h-2 rounded-full transition-all duration-300 ${
                index === activeIndex ? "w-8 bg-brand-400" : "w-2 bg-white/60"
              }`}
              aria-label={`Banner ${index + 1}`}
            />
          ))}
        </div>
      )}
      <HeroPetOverlay tossTrigger={tossTrigger} onTossTreat={onTossTreat} />
    </section>
  );
}

export function CustomerHomePage(): JSX.Element {
  const navigate = useNavigate();
  const { products, loading } = useCatalog();
  const {
    activePet,
    personalizedFeed,
    browsingAllPets,
    browseAllPets,
    resumePersonalization,
    openDrawer,
  } = usePetProfile();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [publicCompanies, setPublicCompanies] = useState<Company[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [tossTrigger, setTossTrigger] = useState(0);

  useEffect(() => {
    const onCartAdd = (): void => setTossTrigger((c) => c + 1);
    window.addEventListener("happypets:cart-add", onCartAdd);
    return () => window.removeEventListener("happypets:cart-add", onCartAdd);
  }, []);

  useEffect(() => {
    void (async () => {
      try { setBanners(await fetchBannersFromSupabase()); }
      catch { setBanners([]); }
    })();
    void fetchPublicCompanies().then(setPublicCompanies).catch(() => setPublicCompanies([]));
  }, []);

  const rankedCompanies = useMemo(() => {
    if (activePet && !browsingAllPets && personalizedFeed?.companies?.length) {
      return personalizedFeed.companies.slice(0, 12);
    }
    return publicCompanies.slice(0, 12);
  }, [activePet, browsingAllPets, personalizedFeed?.companies, publicCompanies]);

  const personalizedProducts = useMemo(() => {
    if (!activePet || browsingAllPets || !personalizedFeed?.products?.length) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return personalizedFeed.products
      .map((row) => byId.get(row.id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 10);
  }, [activePet, browsingAllPets, personalizedFeed?.products, products]);

  const sortedBanners = useMemo(
    () =>
      [...banners]
        .filter((b) => b.position >= 1 && b.position <= 10)
        .sort((a, b) => a.position - b.position),
    [banners],
  );

  const sectionedProducts = useMemo(() => {
    const grouped: Record<string, Product[]> = {
      Dog: [], Cat: [], Treats: [], Fish: [], Hamster: [], Rabbit: [], Birds: [],
    };
    products.forEach((p) => {
      if (p.displaySection !== "Home") grouped[p.displaySection]?.push(p);
    });
    return Object.fromEntries(
      Object.entries(grouped).map(([k, v]) => [k, sortProductsByPosition(v)]),
    ) as Record<ProductCategory, Product[]>;
  }, [products]);

  const trendingProducts = useMemo(
    () => sortProductsByPosition(products.filter((p) => p.tags?.includes("trending"))).slice(0, 8),
    [products],
  );

  const newArrivals = useMemo(
    () =>
      [...products]
        .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
        .slice(0, 8),
    [products],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!normalizedSearch) return [];
    return products
      .filter((p) => {
        const haystack = [p.name, p.brand, p.category, p.productType, p.weight, ...(p.tags ?? [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(normalizedSearch);
      })
      .slice(0, 8);
  }, [normalizedSearch, products]);

  const searchPrompts = useMemo(
    () => [
      { label: "Pet Food", to: "/category/dog" },
      { label: "Treats", to: "/category/treats" },
      { label: "Toys", to: "/category/dog" },
      { label: "Product not found? | Request the product", to: "/request-product" },
      { label: "Requested Products", to: "/requested-products" },
      { label: "Cat Food", to: "/category/cat" },
      { label: "Pet Care Guide", to: "/pet-care" },
    ],
    [],
  );
  const [promptIndex, setPromptIndex] = useState(0);
  const [typedText, setTypedText] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (searchQuery.trim()) return;
    const target = searchPrompts[promptIndex].label;
    let delay = deleting ? 40 : 75;
    if (!deleting && typedText === target) {
      delay = 1400;
    } else if (deleting && typedText === "") {
      setDeleting(false);
      setPromptIndex((i) => (i + 1) % searchPrompts.length);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!deleting && typedText === target) {
        setDeleting(true);
      } else {
        setTypedText(
          deleting ? target.slice(0, Math.max(0, typedText.length - 1)) : target.slice(0, typedText.length + 1),
        );
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [deleting, promptIndex, searchPrompts, searchQuery, typedText]);

  const activePrompt = searchPrompts[promptIndex];

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      navigate(activePrompt.to);
      return;
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes("requested")) {
      navigate("/requested-products");
      return;
    }
    if (lower.includes("request")) {
      navigate(`/request-product?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    if (lower.includes("feeding") || lower.includes("health") || lower.includes("care")) {
      navigate("/pet-care");
      return;
    }
    if (lower === "treats" || lower === "treat") {
      navigate("/category/treats");
      return;
    }
    if (searchResults.length > 0) {
      navigate(`/product/${searchResults[0].slug || searchResults[0].id}`);
    } else {
      navigate(`/request-product?q=${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <HomepagePetStage tossTrigger={tossTrigger} />
      <main className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 pt-3 pb-24 md:gap-6 md:px-6 md:py-8 md:pb-8">
        {/* Search Bar */}
        <section className="relative z-10">
          <form onSubmit={handleSearchSubmit} className="relative">
            <div className="relative w-full overflow-visible">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${typedText || "Pet Food"}`}
                className="input w-full bg-white py-3 pl-4 pr-14 text-sm shadow-soft sm:pr-16"
                aria-label="Search products"
              />

              {/* Baby elephant positioned inside right side of search bar — sucks letters through trunk */}
              {!searchQuery.trim() && (
                <div
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 select-none sm:right-2.5"
                  aria-hidden="true"
                >
                  <motion.div
                    className="relative"
                    animate={
                      deleting
                        ? { rotate: -6, scale: 1.08, x: -2 }
                        : { rotate: 0, scale: 1, x: 0 }
                    }
                    transition={{ duration: 0.18, ease: "easeOut" }}
                  >
                    <img
                      src="https://media.thehappypets.in/mascots/elephant-baby.webp"
                      alt=""
                      draggable={false}
                      loading="eager"
                      decoding="async"
                      className="h-9 w-9 object-contain drop-shadow-[0_3px_6px_rgba(76,47,29,0.2)] sm:h-10 sm:w-10"
                    />

                    {/* Air-sucking wind streaks pulled straight from text into trunk tip */}
                    <AnimatePresence>
                      {deleting && (
                        <>
                          <motion.svg
                            viewBox="0 0 44 24"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="pointer-events-none absolute -left-8 top-0 h-6 w-9 sm:-left-10 sm:w-11"
                          >
                            {[
                              { d: "M 2 6 Q 20 8 40 11", delay: 0 },
                              { d: "M 0 13 Q 20 13 40 12", delay: 0.08 },
                              { d: "M 4 20 Q 22 18 40 13", delay: 0.16 },
                            ].map((p, idx) => (
                              <motion.path
                                key={idx}
                                d={p.d}
                                fill="none"
                                stroke="#38bdf8"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeDasharray="8 14"
                                initial={{ strokeDashoffset: 22 }}
                                animate={{ strokeDashoffset: [22, 0] }}
                                transition={{
                                  duration: 0.28,
                                  repeat: Infinity,
                                  delay: p.delay,
                                  ease: "linear",
                                }}
                              />
                            ))}
                          </motion.svg>

                          {/* Flying sucked letter pulled straight into the raised trunk opening */}
                          {activePrompt.label[typedText.length] && (
                            <motion.span
                              key={`${promptIndex}-${typedText.length}`}
                              initial={{ opacity: 0.95, x: -34, y: 2, scale: 1 }}
                              animate={{ opacity: 0, x: 4, y: -4, scale: 0.25 }}
                              transition={{ duration: 0.22, ease: "easeIn" }}
                              className="pointer-events-none absolute left-0 top-1.5 text-xs font-extrabold text-brand-700"
                            >
                              {activePrompt.label[typedText.length]}
                            </motion.span>
                          )}
                        </>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </div>
              )}
            </div>
          </form>

          {normalizedSearch ? (
            <div className="mt-2 rounded-2xl border border-brand-100 bg-white p-3 shadow-card">
              {searchResults.length ? (
                <div className="divide-y divide-gray-100">
                  {searchResults.map((product) => (
                    <Link
                      key={product.id}
                      to={`/product/${product.slug || product.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl p-2.5 transition hover:bg-brand-50/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-12 w-12 shrink-0 rounded-lg border border-gray-100 object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">{product.name}</p>
                          <p className="text-xs text-muted">
                            {product.brand || product.category}
                            {product.weight ? ` · ${product.weight}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold text-brand-700">
                        {formatInr(calculateDiscountedPrice(product.price, product.discount))}
                      </span>
                    </Link>
                  ))}
                  <div className="pt-2.5 text-right">
                    <Link
                      to={`/request-product?q=${encodeURIComponent(searchQuery.trim())}`}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Not what you&apos;re looking for? Request a product →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-between gap-3 py-4 text-center sm:flex-row sm:text-left px-2">
                  <div>
                    <p className="text-sm font-bold text-ink">
                      Product not found | Request the product
                    </p>
                    <p className="text-xs text-muted">
                      Couldn&apos;t find &ldquo;{searchQuery.trim()}&rdquo;? Tell us and we&apos;ll stock it for you.
                    </p>
                  </div>
                  <Link
                    to={`/request-product?q=${encodeURIComponent(searchQuery.trim())}`}
                    className="btn-primary pressable shrink-0 px-4 py-2 text-xs"
                  >
                    Request the Product →
                  </Link>
                </div>
              )}
            </div>
          ) : null}
        </section>

        <BannerSlider
          banners={sortedBanners}
          tossTrigger={tossTrigger}
          onTossTreat={() => setTossTrigger((c) => c + 1)}
        />

        <CategoryChips />

        {/* Admin-Ranked Featured Companies */}
        {rankedCompanies.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">
                {activePet && !browsingAllPets
                  ? `Top Ranked Brands for ${activePet.pet_name}`
                  : "Featured Brands"}
              </h2>
              {activePet &&
                (browsingAllPets ? (
                  <button
                    type="button"
                    onClick={resumePersonalization}
                    className="text-xs font-bold text-brand-700 hover:underline"
                  >
                    Personalize for {activePet.pet_name}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={browseAllPets}
                    className="text-xs font-semibold text-muted hover:text-ink hover:underline"
                  >
                    Browse All Pets
                  </button>
                ))}
            </div>
            <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {rankedCompanies.map((company) => (
                <button
                  key={company.id}
                  type="button"
                  onClick={() => setSearchQuery(company.name)}
                  className="flex shrink-0 snap-start items-center gap-2.5 rounded-2xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40"
                >
                  {company.logo_url ? (
                    <img
                      src={company.logo_url}
                      alt={company.name}
                      className="h-8 w-8 rounded-lg bg-gray-50 object-contain p-0.5"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-xs font-extrabold text-brand-800">
                      {company.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="text-left">
                    <p className="whitespace-nowrap text-xs font-extrabold text-ink">{company.name}</p>
                    <p className="text-[10px] text-muted">{company.product_count ?? 0} items</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <WalkingPetTreatsStrip />

        {loading ? (
          <section className="card p-3.5 sm:p-5 md:p-6" aria-label="Loading products">
            <div className="skeleton h-5 w-40" />
            <div className="mt-3 flex gap-3 overflow-hidden md:mt-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="w-[46%] min-w-[158px] max-w-[188px] shrink-0 space-y-2 md:min-w-[220px]"
                >
                  <div className="skeleton aspect-square w-full rounded-2xl" />
                  <div className="skeleton h-3 w-16" />
                  <div className="skeleton h-4 w-full" />
                  <div className="skeleton h-4 w-24" />
                  <div className="skeleton h-9 w-full rounded-xl" />
                </div>
              ))}
            </div>
          </section>
        ) : (
          <>
            {activePet && !browsingAllPets && personalizedProducts.length > 0 && (
              <ProductRail
                title={`${activePet.pet_name}'s Top Picks`}
                emoji="🎯"
                description={`Ranked for your ${activePet.pet_type}${activePet.breed ? ` (${activePet.breed})` : ""} using store priority rankings`}
                products={personalizedProducts}
                cta={
                  <button
                    type="button"
                    onClick={browseAllPets}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Browse All Pets
                  </button>
                }
              />
            )}

            <ProductRail
              title="Trending Now"
              emoji="🔥"
              description="Most-loved picks from our catalog"
              products={trendingProducts}
              cta={<Link to="/favorites" className="btn-secondary text-xs px-3 py-1.5">View Favorites</Link>}
            />

            <ProductRail
              title="New Arrivals"
              emoji="✨"
              description="Freshly added to our store"
              products={newArrivals}
            />

            {productCategories.map((category) => (
              <ProductRail
                key={category}
                title={getCategoryLabel(category)}
                emoji={categoryEmojis[category]}
                products={sectionedProducts[category]}
                cta={
                  <Link to={getCategoryPath(category)} className="btn-secondary text-xs px-3 py-1.5">
                    View All
                  </Link>
                }
              />
            ))}
          </>
        )}
      </main>
      <SiteFooter />
    </PageTransition>
  );
}
