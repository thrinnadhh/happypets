import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageTransition } from "@/components/common/PageTransition";
import { Accordion } from "@/components/common/Accordion";
import { EmptyState } from "@/components/common/EmptyState";
import { FeedingGuidePanel } from "@/components/care/FeedingGuidePanel";
import { Navbar } from "@/components/layout/Navbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ProductCard } from "@/components/products/ProductCard";
import { FavoriteButton } from "@/components/products/FavoriteButton";
import { StarIcon } from "@/components/common/Icons";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog } from "@/contexts/CatalogContext";
import { trackEvent } from "@/lib/analytics.js";
import { Product } from "@/types";

const isDevelopment = import.meta.env.DEV;
import { getCategoryLabel, getCategoryPath, productTagLabels, productTagStyles, sortTags } from "@/data/catalog";
import { calculateDiscountedPrice, formatInr, isProductExpired } from "@/lib/commerce";

function normText(value?: string | null): string {
  return (value ?? "").trim().toLowerCase();
}

function isTreatProduct(product: Product): boolean {
  return normText(product.productType).includes("treat");
}

function isDryFoodProduct(product: Product): boolean {
  const t = normText(product.productType);
  return t.includes("dry food") || t === "dry";
}

function isFoodProduct(product: Product): boolean {
  const t = normText(product.productType);
  return (
    isDryFoodProduct(product) ||
    t.includes("wet food") ||
    t.includes("pellet") ||
    t.includes("seed") ||
    t.includes("hay")
  );
}

function buildSlidingRecommendations(current: Product, allProducts: Product[]): {
  title: string;
  subtitle: string;
  items: Product[];
} {
  const available = allProducts.filter(
    (p) => p.id !== current.id && p.quantity > 0 && !isProductExpired(p.expiryDate),
  );
  const sameCategory = available.filter((p) => p.category === current.category);
  const currentBrand = normText(current.brand);
  const sameBrand = (p: Product): boolean => Boolean(currentBrand) && normText(p.brand) === currentBrand;

  const dedupe = (list: Product[]): Product[] => {
    const seen = new Set<string>();
    return list.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  };

  if (isTreatProduct(current)) {
    const sameBrandTreats = sameCategory.filter((p) => isTreatProduct(p) && sameBrand(p));
    const otherBrandTreats = sameCategory.filter((p) => isTreatProduct(p) && !sameBrand(p));
    const firstThreeTreats = [...sameBrandTreats, ...otherBrandTreats].slice(0, 3);

    const sameBrandDryFood = sameCategory.filter((p) => isDryFoodProduct(p) && sameBrand(p));
    const otherBrandDryFood = sameCategory.filter((p) => isDryFoodProduct(p) && !sameBrand(p));

    const combined = dedupe([
      ...firstThreeTreats,
      ...sameBrandDryFood,
      ...otherBrandDryFood,
      ...sameCategory,
    ]);

    return {
      title: `Related ${getCategoryLabel(current.category)} Treats & Dry Food`,
      subtitle: "First 3 picks feature matching treats, followed by dry food from the same & other brands.",
      items: combined.slice(0, 10),
    };
  }

  if (isFoodProduct(current)) {
    const sameBrandTreats = sameCategory.filter((p) => isTreatProduct(p) && sameBrand(p));
    const otherBrandTreats = sameCategory.filter((p) => isTreatProduct(p) && !sameBrand(p));
    const sameBrandRest = sameCategory.filter((p) => sameBrand(p));

    const combined = dedupe([
      ...sameBrandTreats,
      ...otherBrandTreats,
      ...sameBrandRest,
      ...sameCategory,
    ]);

    return {
      title: `${getCategoryLabel(current.category)} Treats & Pairings`,
      subtitle: sameBrandTreats.length
        ? `Treats from ${current.brand} and complementary picks for your pet.`
        : `Popular treats and pairings in ${getCategoryLabel(current.category)}.`,
      items: combined.slice(0, 10),
    };
  }

  const sameBrandItems = sameCategory.filter((p) => sameBrand(p));
  const combined = dedupe([...sameBrandItems, ...sameCategory]);
  return {
    title: `More ${getCategoryLabel(current.category)} Picks`,
    subtitle: "Available in shop right now.",
    items: combined.slice(0, 10),
  };
}

export function ProductDetailPage(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const { products, getProductById } = useCatalog();
  const { addToCart, getItemQuantity, orders } = useCart();
  const { user, token } = useAuth();
  const product = id ? getProductById(id) : undefined;
  const [activeImage, setActiveImage] = useState(product?.gallery?.[0] ?? product?.image ?? "");
  const [quantity, setQuantity] = useState(1);
  const [cartNotice, setCartNotice] = useState("");
  const [cartError, setCartError] = useState("");

  const previouslyOrderedAvailable = useMemo(() => {
    if (!orders.length || !products.length) return [];
    const seenIds = new Set<string>();
    const results: Product[] = [];
    for (const order of orders) {
      for (const item of order.items ?? []) {
        if (!item.productId || item.productId === id || seenIds.has(item.productId)) continue;
        const match = products.find(
          (p) => p.id === item.productId && p.quantity > 0 && !isProductExpired(p.expiryDate),
        );
        if (match) {
          seenIds.add(match.id);
          results.push(match);
        }
      }
    }
    return results.slice(0, 10);
  }, [id, orders, products]);

  const smartRecommendations = useMemo(
    () => (product ? buildSlidingRecommendations(product, products) : { title: "", subtitle: "", items: [] }),
    [product, products],
  );

  useEffect(() => {
    if (!product?.slug || !id) return;
    if (id !== product.slug) {
      navigate(`/product/${product.slug}`, { replace: true });
    }
  }, [id, navigate, product?.slug]);

  useEffect(() => {
    setActiveImage(product?.gallery?.[0] ?? product?.image ?? "");
  }, [product]);

  useEffect(() => {
    if (!cartNotice) return;
    const timer = window.setTimeout(() => setCartNotice(""), 2200);
    return () => window.clearTimeout(timer);
  }, [cartNotice]);

  if (!product) {
    return (
      <PageTransition className="min-h-screen bg-page">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-10 md:px-6">
          <EmptyState
            title="Product not found"
            description="The product you tried to open no longer exists in the current catalog."
          />
          <div className="mt-4 text-center">
            <button onClick={() => navigate("/")} className="btn-primary">
              Go Back Home
            </button>
          </div>
        </main>
      </PageTransition>
    );
  }

  const discountedPrice = calculateDiscountedPrice(product.price, product.discount);
  const gallery = product.gallery?.length ? product.gallery : [product.image];
  const rating = product.rating ?? 4.8;
  const tags = sortTags(product.tags ?? []);
  const isExpired = isProductExpired(product.expiryDate);
  const isOutOfStock = product.quantity <= 0;
  const quantityAtLimit = quantity >= Math.max(product.quantity, 1);
  const addToCartDisabled = isExpired || isOutOfStock;

  const handleAddToCart = (): void => {
    if (addToCartDisabled) {
      setCartError(isExpired ? "This product has expired." : "This product is out of stock.");
      return;
    }
    setCartError("");
    const payload = { productId: product.id, quantity, userId: user?.id ?? null, tokenPresent: Boolean(token) };
    if (isDevelopment) console.log("[cart][frontend] add-to-cart click", payload);
    void addToCart(product.id, quantity)
      .then(() => {
        trackEvent("add_to_cart", {
          product_name: product.name,
          price: discountedPrice,
          currency: "INR",
          items: quantity,
        });
        if (isDevelopment) console.log("[cart][frontend] add-to-cart success", payload);
        setCartNotice(`${quantity} item${quantity > 1 ? "s" : ""} added to cart.`);
      })
      .catch((issue) => {
        if (isDevelopment) console.error("[cart][frontend] add-to-cart failure", { ...payload, issue });
        setCartError(issue instanceof Error ? issue.message : "Unable to add this product to cart.");
      });
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-3 pt-4 pb-28 md:gap-8 md:px-6 md:py-8 md:pb-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-muted">
          <Link to="/" className="hover:text-brand-700">Home</Link>
          <span>›</span>
          <Link to={getCategoryPath(product.category)} className="hover:text-brand-700">
            {getCategoryLabel(product.category)}
          </Link>
          <span>›</span>
          <span className="font-semibold text-ink">{product.name}</span>
        </nav>

        {/* Main product section */}
        <section className="card grid gap-5 p-4 md:gap-6 md:p-8 lg:grid-cols-[1fr_1fr]">
          {/* Image gallery */}
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl bg-gray-50">
              <motion.img
                key={activeImage}
                initial={{ opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
                src={activeImage}
                alt={`${product.brand ? `${product.brand} ` : ""}${product.name} — Buy in Tirupati | The Happy Pets`}
                fetchPriority="high"
                decoding="async"
                className="h-[280px] w-full object-cover sm:h-[360px] md:h-[460px]"
              />
              {gallery.length > 1 ? (
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-white/80 px-2.5 py-1 backdrop-blur-sm md:hidden">
                  {gallery.map((img, i) => (
                    <button
                      key={`dot-${img}-${i}`}
                      type="button"
                      aria-label={`View image ${i + 1}`}
                      onClick={() => setActiveImage(img)}
                      className={`h-2 rounded-full transition-all ${
                        activeImage === img ? "w-5 bg-brand-600" : "w-2 bg-gray-400/70"
                      }`}
                    />
                  ))}
                </div>
              ) : null}
            </div>
            {gallery.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {gallery.map((img, i) => (
                  <button
                    key={`${img}-${i}`}
                    onClick={() => setActiveImage(img)}
                    className={`shrink-0 overflow-hidden rounded-lg border-2 transition ${
                      activeImage === img ? "border-brand-400 shadow-glow-sm" : "border-gray-200"
                    }`}
                  >
                    <img src={img} alt={`${product.name} ${i + 1}`} className="h-16 w-16 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
                  {getCategoryLabel(product.category)}
                </p>
                <h1 className="mt-2 text-3xl font-extrabold text-ink md:text-4xl">{product.name}</h1>
                <p className="mt-1 text-sm font-semibold text-muted">{product.brand}</p>

                {/* Tags */}
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-lg border border-brand-200 bg-white px-3 py-1 text-xs font-bold text-brand-700">
                    {product.productType}
                  </span>
                  {product.lifeStage && (
                    <span className="rounded-lg bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
                      {product.lifeStage}
                    </span>
                  )}
                  {product.isSample && (
                    <span className="rounded-lg bg-ink px-3 py-1 text-xs font-bold text-white">
                      Sample
                    </span>
                  )}
                  {isExpired && (
                    <span className="rounded-lg bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                      Expired
                    </span>
                  )}
                  {tags.map((tag) => (
                    <span key={tag} className={`rounded-lg border px-3 py-1 text-xs font-bold ${productTagStyles[tag]}`}>
                      {productTagLabels[tag]}
                    </span>
                  ))}
                </div>
              </div>
              <FavoriteButton productId={product.id} />
            </div>

            {/* Rating */}
            <div className="flex items-center gap-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <StarIcon key={i} className={`h-4 w-4 text-brand-400 ${i < Math.round(rating) ? "" : "opacity-20"}`} />
              ))}
              <span className="ml-1 text-sm text-muted">{rating.toFixed(1)}</span>
            </div>

            {/* Description */}
            <p className="text-sm leading-7 text-muted">{product.description}</p>

            {/* Price box */}
            <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <p className="text-3xl font-extrabold text-ink">{formatInr(discountedPrice)}</p>
                {product.discount ? (
                  <>
                    <p className="text-lg text-muted line-through">{formatInr(product.price)}</p>
                    <span className="rounded-full bg-brand-400 px-3 py-0.5 text-xs font-bold text-ink">
                      {product.discount}% off
                    </span>
                  </>
                ) : null}
              </div>
              <p className="mt-2 text-sm font-semibold text-muted">
                {isExpired ? "⚠️ Expired" : isOutOfStock ? "⚠️ Out of stock" : `✅ ${product.quantity} in stock`}
              </p>
            </div>

            {/* Specs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["⚖️", "Weight", product.weight || "—"],
                ["📦", "Pack", `${product.packetCount}`],
                ["🏭", "Mfg.", product.manufactureDate],
                ["📅", "Expiry", product.expiryDate],
              ].map(([icon, label, value]) => (
                <div key={label} className="rounded-xl border border-gray-100 bg-white p-3 text-center">
                  <p className="text-lg">{icon}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-muted">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>

            {/* Add to cart */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-xl border border-gray-200 bg-white p-1">
                <button
                  onClick={() => setQuantity((c) => Math.max(1, c - 1))}
                  disabled={quantity <= 1}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-lg font-bold text-ink transition hover:bg-brand-50 disabled:opacity-30"
                >
                  −
                </button>
                <span className="min-w-[40px] text-center text-sm font-bold text-ink">{quantity}</span>
                <button
                  onClick={() => setQuantity((c) => Math.min(product.quantity, c + 1))}
                  disabled={addToCartDisabled || quantityAtLimit}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-lg font-bold text-ink transition hover:bg-brand-50 disabled:opacity-30"
                >
                  +
                </button>
              </div>

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                disabled={addToCartDisabled}
                onClick={handleAddToCart}
                className="btn-primary flex-1 justify-center py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExpired ? "Expired" : isOutOfStock ? "Out of Stock" : "🛒 Add to Cart"}
              </motion.button>

              <span className="text-xs text-muted">In cart: {getItemQuantity(product.id)}</span>
            </div>

            {cartNotice && (
              <p className="rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-green-700">{cartNotice}</p>
            )}
            {cartError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{cartError}</p>
            )}
          </div>
        </section>

        {/* Customer Purchase History (available in shop) */}
        {previouslyOrderedAvailable.length ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
                  Buy Again
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-ink">
                  Previously Ordered by You (In Stock)
                </h2>
              </div>
              <Link to="/orders" className="btn-secondary text-xs px-3 py-1.5">
                View Orders
              </Link>
            </div>

            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 no-scrollbar md:gap-4">
              {previouslyOrderedAvailable.map((rp) => (
                <div key={rp.id} className="w-[46%] min-w-[158px] max-w-[188px] shrink-0 snap-start md:w-auto md:min-w-[260px] md:max-w-[260px]">
                  <ProductCard product={rp} />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Smooth CSS Grid Feeding Guide Accordion */}
        <Accordion title={`🥣 Feeding Guide for ${product.name}`}>
          <FeedingGuidePanel
            compact
            productId={product.id}
            productCompanyId={product.companyId}
            productName={product.name}
            kcalPer100g={product.feedingKcalPer100g}
            productNotes={product.feedingNotes}
          />
        </Accordion>

        {/* Smart Sliding-Window Recommendations */}
        {smartRecommendations.items.length ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
                  Recommended For Your Pet
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-ink">
                  {smartRecommendations.title}
                </h2>
                <p className="mt-0.5 text-xs text-muted">{smartRecommendations.subtitle}</p>
              </div>
              <div className="flex gap-2">
                <Link to={getCategoryPath(product.category)} className="btn-secondary text-xs px-3 py-1.5">
                  View All {getCategoryLabel(product.category)}
                </Link>
              </div>
            </div>

            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 no-scrollbar md:gap-4">
              {smartRecommendations.items.map((rp) => (
                <div key={rp.id} className="w-[46%] min-w-[158px] max-w-[188px] shrink-0 snap-start md:w-auto md:min-w-[260px] md:max-w-[260px]">
                  <ProductCard product={rp} />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      {/* Sticky mobile Add-to-Cart bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-brand-100 bg-white/95 px-4 py-2.5 shadow-[0_-6px_24px_rgba(15,25,35,0.08)] backdrop-blur-lg md:hidden"
        style={{ paddingBottom: "max(0.65rem, env(safe-area-inset-bottom))" }}
      >
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight text-ink">{formatInr(discountedPrice)}</p>
          {product.discount ? (
            <p className="text-xs text-muted line-through">{formatInr(product.price)}</p>
          ) : (
            <p className="truncate text-[11px] text-muted">{product.weight || "In stock"}</p>
          )}
        </div>
        <button
          type="button"
          disabled={addToCartDisabled}
          onClick={handleAddToCart}
          className="btn-primary min-h-[44px] flex-1 justify-center px-5 text-sm font-extrabold disabled:opacity-50"
        >
          {isExpired ? "Expired" : isOutOfStock ? "Out of Stock" : "🛒 Add to Cart"}
        </button>
      </div>
      <SiteFooter />
    </PageTransition>
  );
}
