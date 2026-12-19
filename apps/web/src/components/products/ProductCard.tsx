import { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { FavoriteButton } from "@/components/products/FavoriteButton";
import { StarIcon } from "@/components/common/Icons";
import { useCart } from "@/contexts/CartContext";
import { getCategoryLabel, productTagLabels, productTagStyles, sortTags } from "@/data/catalog";
import { calculateDiscountedPrice, formatInr, isProductExpired } from "@/lib/commerce";
import { trackEvent } from "@/lib/analytics.js";
import { Product } from "@/types";

export function ProductCard({ product }: { product: Product }): JSX.Element {
  const { items, addToCart, updateQuantity, removeItem, getItemQuantity } = useCart();
  const [adding, setAdding] = useState(false);
  const discountedPrice = calculateDiscountedPrice(product.price, product.discount);
  const rating = product.rating ?? 4.8;
  const tags = sortTags(product.tags ?? []);
  const isRecommended = tags.includes("recommended");
  const expired = isProductExpired(product.expiryDate);
  const outOfStock = product.quantity <= 0 || expired;
  const cartQty = getItemQuantity(product.id);
  const cartItem = items.find((item) => item.productId === product.id);
  const atStockLimit = cartQty >= product.quantity;

  const handleQuickAdd = async (event: React.MouseEvent<HTMLButtonElement>): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();
    if (outOfStock || adding) return;
    setAdding(true);
    try {
      await addToCart(product.id, 1);
      trackEvent("add_to_cart", { product_id: product.id, product_name: product.name, price: discountedPrice });
    } finally {
      setAdding(false);
    }
  };

  const handleMobileStep = async (
    event: React.MouseEvent<HTMLButtonElement>,
    delta: number,
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();
    if (adding || !cartItem) return;
    setAdding(true);
    try {
      const next = cartQty + delta;
      if (next <= 0) {
        await removeItem(cartItem.id);
      } else if (next <= product.quantity) {
        await updateQuantity(cartItem.id, next);
      }
    } finally {
      setAdding(false);
    }
  };

  const handlePointerMove = (event: React.MouseEvent<HTMLElement>): void => {
    if (!isRecommended) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <motion.article
      whileHover={{ y: -6 }}
      whileTap={{ scale: 0.98 }}
      onMouseMove={handlePointerMove}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-white shadow-soft md:block md:rounded-[30px] md:shadow-[0_18px_44px_rgba(78,58,31,0.1)] ${
        isRecommended
          ? "spotlight-card border-[#e9c86e] ring-1 ring-[#e9c86e]/40 md:shadow-[0_22px_54px_rgba(212,175,55,0.2)]"
          : "border-gray-100 md:border-white/70"
      }`}
    >
      {/* Mobile-first compact 2-col card (< 768px) */}
      <div className="flex h-full flex-col md:hidden">
        <div className="relative aspect-square w-full overflow-hidden bg-[#f8f2e7]">
          <Link to={`/product/${product.slug || product.id}`} className="block h-full w-full">
            <img
              src={product.image}
              alt={`${product.brand ? `${product.brand} ` : ""}${product.name} — Buy in Tirupati | The Happy Pets`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </Link>
          {product.discount ? (
            <motion.span
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 460, damping: 22 }}
              className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold text-[#17324a]"
            >
              {product.discount}% OFF
            </motion.span>
          ) : null}
          <FavoriteButton
            productId={product.id}
            className="absolute right-2 top-2 z-10 !h-9 !w-9 !p-0"
          />
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-2.5">
          <Link to={`/product/${product.slug || product.id}`} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {product.brand || getCategoryLabel(product.category)}
              </p>
              {expired ? (
                <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                  Expired
                </span>
              ) : product.isSample ? (
                <span className="shrink-0 rounded bg-[#17324a] px-1.5 py-0.5 text-[9px] font-bold text-white">
                  Sample
                </span>
              ) : null}
            </div>

            <h3 className="line-clamp-2 min-h-[2.3rem] text-[13px] font-bold leading-[1.15] text-ink">
              {product.name}
            </h3>

            <p className="truncate text-[11px] text-slate-500">
              {product.weight ? `${product.weight} · ` : ""}
              {product.packetCount} pack
            </p>

            <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
              <span className="text-[15px] font-extrabold text-ink">
                {formatInr(discountedPrice)}
              </span>
              {product.discount ? (
                <span className="text-[11px] text-slate-400 line-through">
                  {formatInr(product.price)}
                </span>
              ) : null}
            </div>
          </Link>

          <div className="mt-auto pt-1.5">
            {cartQty > 0 && cartItem ? (
              <div className="flex min-h-[38px] items-center justify-between rounded-xl border border-brand-300 bg-brand-50 px-1">
                <button
                  type="button"
                  disabled={adding}
                  onClick={(e) => void handleMobileStep(e, -1)}
                  aria-label={`Decrease quantity of ${product.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-extrabold text-brand-800 active:scale-95"
                >
                  −
                </button>
                <span className="text-xs font-extrabold text-ink">{cartQty}</span>
                <button
                  type="button"
                  disabled={adding || atStockLimit}
                  onClick={(e) => void handleMobileStep(e, 1)}
                  aria-label={`Increase quantity of ${product.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-extrabold text-brand-800 disabled:opacity-35 active:scale-95"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => void handleQuickAdd(e)}
                disabled={outOfStock || adding}
                className="flex min-h-[38px] w-full items-center justify-center rounded-xl bg-brand-gradient px-3 text-xs font-extrabold text-ink shadow-glow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500 disabled:shadow-none"
              >
                {adding ? "Adding…" : expired ? "Expired" : outOfStock ? "Out of Stock" : "Add to Cart"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tablet & Desktop card (>= 768px — layout locked) */}
      <div className="hidden md:block">
        <FavoriteButton productId={product.id} className="absolute left-3 top-3 z-10 md:left-4 md:top-4" />
        <button
          type="button"
          onClick={(e) => void handleQuickAdd(e)}
          disabled={outOfStock || adding}
          aria-label={`Add ${product.name} to cart`}
          title={outOfStock ? "Unavailable" : "Add to cart"}
          className="absolute right-3 top-3 z-10 inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-full border border-white/80 bg-white/95 px-2.5 text-base font-extrabold text-[#17324a] shadow-soft backdrop-blur-sm transition hover:scale-105 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-45 md:right-4 md:top-4"
        >
          {adding ? "…" : cartQty > 0 ? `+${cartQty}` : "+"}
        </button>
        <Link to={`/product/${product.slug || product.id}`} className="block">
          <div className="relative overflow-hidden bg-[#f8f2e7]">
            <img
              src={product.image}
              alt={`${product.brand ? `${product.brand} ` : ""}${product.name} — Buy in Tirupati | The Happy Pets`}
              loading="lazy"
              decoding="async"
              className="h-44 w-full object-cover transition duration-500 group-hover:scale-[1.04] sm:h-48 md:h-60"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102232]/18 via-transparent to-transparent opacity-0 transition duration-300 group-hover:opacity-100" />
            {product.discount ? (
              <span className="absolute left-3 top-14 rounded-full bg-[#D4AF37] px-2.5 py-1 text-[10px] font-semibold text-[#17324a] md:left-4 md:top-16 md:px-3 md:text-xs">
                {product.discount}% OFF
              </span>
            ) : null}
            {product.isSample ? (
              <span className="absolute left-3 top-24 rounded-full bg-[#17324a] px-2.5 py-1 text-[10px] font-semibold text-white md:left-4 md:top-28 md:px-3 md:text-xs">
                Sample
              </span>
            ) : null}
            {expired ? (
              <span className="absolute left-3 top-32 rounded-full bg-rose-100 px-2.5 py-1 text-[10px] font-semibold text-rose-700 md:left-4 md:top-36 md:px-3 md:text-xs">
                Expired
              </span>
            ) : null}
            {tags.length ? (
              <div className="absolute inset-x-3 bottom-3 flex flex-wrap gap-1.5 md:inset-x-4 md:bottom-4 md:gap-2">
                {tags.slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] md:px-3 md:text-[11px] md:tracking-[0.16em] ${productTagStyles[tag]}`}
                  >
                    {productTagLabels[tag]}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="absolute inset-x-3 bottom-11 translate-y-4 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:inset-x-4 md:bottom-14">
              <span className="inline-flex rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#17324a] shadow-soft md:px-4 md:py-2 md:text-sm">
                Quick View
              </span>
            </div>
          </div>

          <div className="space-y-3 p-3.5 sm:p-4 md:space-y-4 md:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 md:text-xs md:tracking-[0.18em]">{product.brand}</p>
              <div className="flex flex-wrap items-center justify-end gap-1.5 md:gap-2">
                {product.lifeStage ? (
                  <span className="rounded-full bg-[#eef4fb] px-2.5 py-1 text-[10px] font-medium text-[#2f4f6f] md:px-3 md:text-xs">
                    {product.lifeStage}
                  </span>
                ) : null}
                <span className="rounded-full bg-[#f6efe3] px-2.5 py-1 text-[10px] font-medium text-slate-600 md:px-3 md:text-xs">
                    {getCategoryLabel(product.category)}
                  </span>
              </div>
            </div>

            <div>
              <h3 className="font-heading text-xl font-semibold leading-tight text-ink sm:text-2xl md:text-[1.65rem]">{product.name}</h3>
              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-500 sm:text-sm sm:leading-6 md:mt-2 md:leading-7">{product.description}</p>
            </div>

            <div className="flex items-center gap-1 text-brand-400">
              {Array.from({ length: 5 }).map((_, index) => (
                <StarIcon key={index} className={`h-3.5 w-3.5 md:h-4 md:w-4 ${index < Math.round(rating) ? "" : "opacity-20"}`} />
              ))}
              <span className="ml-1.5 text-[11px] font-medium text-slate-500 md:ml-2 md:text-xs">{rating.toFixed(1)}</span>
            </div>

            <div className="flex items-end justify-between gap-3 border-t border-[#efe3d1] pt-3 md:gap-4 md:pt-4">
              <div>
                <p className="text-xl font-semibold text-ink md:text-2xl">{formatInr(discountedPrice)}</p>
                {product.discount ? (
                  <p className="text-xs text-slate-400 line-through md:text-sm">{formatInr(product.price)}</p>
                ) : (
                  <p className="text-xs text-slate-400 md:text-sm">
                    {product.weight} • {product.packetCount} pack
                  </p>
                )}
              </div>
              <span className="rounded-full bg-[#17324a] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-white md:px-4 md:text-xs md:tracking-[0.14em]">
                View
              </span>
            </div>
          </div>
        </Link>
      </div>
    </motion.article>
  );
}
