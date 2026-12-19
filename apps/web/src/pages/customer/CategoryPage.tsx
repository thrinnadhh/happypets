import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, useParams } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ProductCard } from "@/components/products/ProductCard";
import { useCatalog } from "@/contexts/CatalogContext";
import { calculateDiscountedPrice } from "@/lib/commerce";
import {
  categoryLifeStages,
  categoryCopy,
  getCategoryLabel,
  getCategoryFromSlug,
  getCategoryPath,
  normalizeLifeStage,
  productTagLabels,
  productTagStyles,
  productTags,
  sortProductsByPosition,
} from "@/data/catalog";
import { ProductTag } from "@/types";

const categoryEmojis: Record<string, string> = {
  Dog: "🐕", Cat: "🐱", Fish: "🐠", Hamster: "🐹", Rabbit: "🐰", Birds: "🦜",
};

export function CategoryPage(): JSX.Element {
  const { type } = useParams();
  const category = getCategoryFromSlug(type);
  const { products } = useCatalog();
  const [selectedBrand, setSelectedBrand] = useState<string>("All");
  const [selectedLifeStage, setSelectedLifeStage] = useState<string>("All");
  const [selectedTag, setSelectedTag] = useState<ProductTag | "all">("all");
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc">("featured");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  useEffect(() => {
    setSelectedBrand("All");
    setSelectedLifeStage("All");
    setSelectedTag("all");
    setSortBy("featured");
    setMobileFilterOpen(false);
  }, [category]);

  const categoryProducts = useMemo(() => {
    if (!category) return [];
    if (category === "Treats") {
      return sortProductsByPosition(
        products.filter(
          (p) =>
            p.category === "Treats" ||
            (p.productType ?? "").toLowerCase().includes("treat") ||
            (p.name ?? "").toLowerCase().includes("treat"),
        ),
      );
    }
    return sortProductsByPosition(products.filter((p) => p.category === category));
  }, [category, products]);

  const brands = useMemo(
    () => ["All", ...new Set(categoryProducts.map((p) => p.brand))],
    [categoryProducts],
  );
  const lifeStages = useMemo(
    () => (category ? ["All", ...(categoryLifeStages[category] ?? [])] : ["All"]),
    [category],
  );
  const filteredProducts = useMemo(() => {
    const base = categoryProducts.filter((p) => {
      const matchesBrand = selectedBrand === "All" || p.brand === selectedBrand;
      const resolved = normalizeLifeStage(p.category, p.lifeStage, `${p.name} ${p.description ?? ""}`);
      const matchesStage = selectedLifeStage === "All" || resolved === selectedLifeStage;
      const matchesTag = selectedTag === "all" || p.tags?.includes(selectedTag);
      return matchesBrand && matchesStage && matchesTag;
    });

    if (sortBy === "price-asc") {
      return [...base].sort(
        (a, b) => calculateDiscountedPrice(a.price, a.discount) - calculateDiscountedPrice(b.price, b.discount),
      );
    }
    if (sortBy === "price-desc") {
      return [...base].sort(
        (a, b) => calculateDiscountedPrice(b.price, b.discount) - calculateDiscountedPrice(a.price, a.discount),
      );
    }
    return base;
  }, [categoryProducts, selectedBrand, selectedLifeStage, selectedTag, sortBy]);

  if (!category) {
    return (
      <PageTransition className="min-h-screen bg-page">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <EmptyState
            title="Category not found"
            description="That category route does not match the current HappyPets catalog."
          />
          <div className="mt-4 text-center">
            <Link to="/" className="btn-primary">Return Home</Link>
          </div>
        </main>
      </PageTransition>
    );
  }

  const hasActiveFilter = selectedBrand !== "All" || selectedLifeStage !== "All" || selectedTag !== "all";
  const activeFilterCount =
    (selectedBrand !== "All" ? 1 : 0) +
    (selectedLifeStage !== "All" ? 1 : 0) +
    (selectedTag !== "all" ? 1 : 0);

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 pt-4 pb-24 md:gap-6 md:px-6 md:py-8 md:pb-8">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-2xl"
          style={{ background: "linear-gradient(135deg, #0df2f2 0%, #00a8a8 60%, #005f60 100%)" }}
        >
          <div className="flex items-center gap-4 px-5 py-6 md:gap-6 md:px-8 md:py-14">
            <div className="flex-1">
              <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur-sm md:text-xs">
                Category
              </span>
              <h1 className="mt-2.5 text-[clamp(1.65rem,6.5vw,3rem)] font-extrabold text-white md:mt-4">
                {categoryEmojis[category]} {getCategoryLabel(category)}
              </h1>
              <p className="mt-2 max-w-xl text-xs text-white/85 sm:text-sm md:mt-3 md:text-base">{categoryCopy[category]}</p>
              <div className="mt-4 flex flex-wrap gap-2.5 md:mt-6 md:gap-3">
                <Link to="/" className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-brand-700 shadow-glow transition hover:scale-105 md:px-5 md:py-2.5 md:text-sm">
                  ← Back Home
                </Link>
                <a href="#products" className="rounded-xl border-2 border-white/40 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 md:px-5 md:py-2.5 md:text-sm">
                  Browse Products
                </a>
              </div>
            </div>
            {/* Stats */}
            <div className="hidden shrink-0 grid-cols-2 gap-3 md:grid">
              {[
                ["🏷️", `${categoryProducts.length}`, "Products"],
                ["🏬", `${brands.length - 1}`, "Brands"],
              ].map(([emoji, val, label]) => (
                <div key={label} className="rounded-xl bg-white/20 p-4 text-center backdrop-blur-sm">
                  <span className="text-2xl">{emoji}</span>
                  <p className="mt-1 text-2xl font-extrabold text-white">{val}</p>
                  <p className="text-xs text-white/70">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        {/* Mobile Compact Filter & Sort Trigger Bar (< 768px) */}
        <div className="flex items-center justify-between gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-4 text-xs font-extrabold text-ink shadow-soft active:scale-95"
          >
            <span>⚙️ Filter</span>
            {activeFilterCount > 0 ? (
              <span className="badge">{activeFilterCount}</span>
            ) : null}
          </button>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "featured" | "price-asc" | "price-desc")}
            className="input min-h-[42px] flex-1 rounded-xl bg-white py-2 text-xs font-bold"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>

        {/* Mobile Bottom Sheet Filter Drawer */}
        <AnimatePresence>
          {mobileFilterOpen ? (
            <div className="fixed inset-0 z-40 flex items-end md:hidden">
              <motion.button
                type="button"
                aria-label="Close filters"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileFilterOpen(false)}
                className="fixed inset-0 bg-ink/35 backdrop-blur-xs"
              />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 max-h-[82vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-card"
                style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
              >
                <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
                  <p className="text-sm font-extrabold text-ink">Filter {getCategoryLabel(category)}</p>
                  <div className="flex items-center gap-2">
                    {hasActiveFilter ? (
                      <button
                        type="button"
                        onClick={() => { setSelectedBrand("All"); setSelectedLifeStage("All"); setSelectedTag("all"); }}
                        className="text-xs font-bold text-rose-600"
                      >
                        Reset
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setMobileFilterOpen(false)}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-bold text-ink"
                    >
                      Done
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Brand</p>
                    <div className="flex flex-wrap gap-2">
                      {brands.map((brand) => (
                        <button
                          key={brand}
                          type="button"
                          onClick={() => setSelectedBrand(brand)}
                          className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            selectedBrand === brand
                              ? "border-brand-400 bg-brand-50 text-brand-700"
                              : "border-gray-200 bg-white text-muted"
                          }`}
                        >
                          {brand}
                        </button>
                      ))}
                    </div>
                  </div>

                  {categoryLifeStages[category]?.length ? (
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Life Stage</p>
                      <div className="flex flex-wrap gap-2">
                        {lifeStages.map((stage) => (
                          <button
                            key={stage}
                            type="button"
                            onClick={() => setSelectedLifeStage(stage)}
                            className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              selectedLifeStage === stage
                                ? "border-brand-400 bg-brand-50 text-brand-700"
                                : "border-gray-200 bg-white text-muted"
                            }`}
                          >
                            {stage}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Tags</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTag("all")}
                        className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          selectedTag === "all"
                            ? "border-brand-400 bg-brand-400 text-ink"
                            : "border-gray-200 bg-white text-muted"
                        }`}
                      >
                        All
                      </button>
                      {productTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTag(tag)}
                          className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            selectedTag === tag
                              ? productTagStyles[tag]
                              : "border-gray-200 bg-white text-muted"
                          }`}
                        >
                          {productTagLabels[tag]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>

        {/* Desktop Filters (>= 768px — untouched layout) */}
        <section id="filters" className="hidden md:block card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4 mb-4">
            <p className="text-sm font-bold uppercase tracking-widest text-brand-700">Filters</p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => { setSelectedBrand("All"); setSelectedLifeStage("All"); setSelectedTag("all"); }}
                className="btn-ghost text-xs text-red-500 hover:bg-red-50"
              >
                ✕ Reset
              </button>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {/* Brands */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Brand</p>
              <div className="flex flex-wrap gap-2">
                {brands.map((brand) => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setSelectedBrand(brand)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      selectedBrand === brand
                        ? "border-brand-400 bg-brand-50 text-brand-700 shadow-glow-sm"
                        : "border-gray-200 bg-white text-muted hover:border-brand-200 hover:text-ink"
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>
            </div>

            {/* Life Stages */}
            {categoryLifeStages[category]?.length ? (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Life Stage</p>
                <div className="flex flex-wrap gap-2">
                  {lifeStages.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setSelectedLifeStage(stage)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        selectedLifeStage === stage
                          ? "border-brand-400 bg-brand-50 text-brand-700 shadow-glow-sm"
                          : "border-gray-200 bg-white text-muted hover:border-brand-200 hover:text-ink"
                      }`}
                    >
                      {stage}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Tags */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Tags</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTag("all")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    selectedTag === "all"
                      ? "border-brand-400 bg-brand-400 text-ink shadow-glow-sm"
                      : "border-gray-200 bg-white text-muted hover:border-brand-200"
                  }`}
                >
                  All
                </button>
                {productTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      selectedTag === tag
                        ? productTagStyles[tag]
                        : "border-gray-200 bg-white text-muted hover:border-brand-200"
                    }`}
                  >
                    {productTagLabels[tag]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Products */}
        <section id="products" className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-extrabold text-ink">
              {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"} found
            </h2>
            <Link to={getCategoryPath(category)} className="btn-secondary text-xs px-3 py-1.5">Refresh</Link>
          </div>

          {filteredProducts.length ? (
            <motion.div
              layout
              className="grid grid-cols-2 gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4"
            >
              <AnimatePresence mode="popLayout">
                {filteredProducts.map((product) => (
                  <motion.div
                    key={product.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full"
                  >
                    <ProductCard product={product} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <EmptyState
              icon={categoryEmojis[category]}
              title="No products match these filters"
              description="Try another brand or tag combination."
            />
          )}
        </section>
      </main>
      <SiteFooter />
    </PageTransition>
  );
}
