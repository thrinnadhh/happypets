import { getR2PublicBaseUrl, type Env as BaseEnv } from "../functions/_lib/env";
import { ApiError, handleApiError, jsonResponse, requireAdminUser } from "../functions/_lib/auth";
import {
  handleNotifyBookingWhatsApp,
  handleNotifyOrderWhatsApp,
  handlePaymentsConfig,
  handlePaymentsCreateOrder,
  handlePaymentsRefund,
  handlePaymentsVerifyOrder,
  handlePaymentsWebhook,
  handleRecordAnalyticsEvent,
  handleSendWhatsAppOtp,
  handleStorageStats,
  handleSubmitCareDocument,
  handleVerifyWhatsAppOtp,
} from "../functions/_lib/handlers";
import {
  ALLOWED_MEDIA_FOLDERS,
  detectImageMimeFromBytes,
  extensionForMime,
  extractR2KeyFromInput,
  MAX_MEDIA_SIZE_BYTES,
} from "../functions/_lib/media";
import { CACHE_KEYS, checkRateLimit, getOrSetCache, invalidateCatalogCache } from "../functions/_lib/redis";
import { withSecurityHeaders } from "../functions/_lib/security";
import {
  adminSupabaseRequest,
  fetchPersonalizedCatalogPayload,
  fetchPetSpotlightForAdmin,
  fetchPublicBannersPayload,
  fetchPublicCareHubPayload,
  fetchPublicCategoriesPayload,
  fetchPublicCompaniesPayload,
  fetchPublicPetSpotlightsPayload,
  fetchPublicProductByIdPayload,
  fetchPublicProductBySlugPayload,
  fetchPublicProductsPayload,
  fetchPublicSeoSettings,
  fetchSupabasePublicRest,
  updatePetSpotlightWithAdminToken,
  type PublicCompanyRow,
  type SiteSeoSettings,
} from "../functions/_lib/supabase";

export interface WorkerEnv extends BaseEnv {
  ASSETS: Fetcher;
}

const SITE_ORIGIN = "https://thehappypets.in";
const SITE_NAME = "The Happy Pets";
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EXCLUDED_CATEGORY_SLUGS = new Set(["all"]);

const STATIC_SITEMAP_ROUTES: Array<{
  path: string;
  changefreq: string;
  priority: string;
}> = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/pet-shop-tirupati", changefreq: "weekly", priority: "0.9" },
  { path: "/dog-food-tirupati", changefreq: "weekly", priority: "0.9" },
  { path: "/cat-food-tirupati", changefreq: "weekly", priority: "0.9" },
  { path: "/pet-grooming-tirupati", changefreq: "weekly", priority: "0.9" },
  { path: "/vet-care-tirupati", changefreq: "weekly", priority: "0.9" },
  { path: "/grooming", changefreq: "weekly", priority: "0.8" },
  { path: "/pet-care", changefreq: "weekly", priority: "0.8" },
  { path: "/customer/contact", changefreq: "monthly", priority: "0.5" },
];

const TIRUPATI_NEIGHBORHOODS = [
  "Air Bypass Road",
  "Bairagipattedda",
  "Tiruchanoor",
  "Renigunta Road",
  "Balaji Colony",
  "Alipiri",
  "Korlagunta",
  "MR Palli",
  "SV Nagar",
  "TUDA Road",
  "KT Road",
  "Padmavathi Puram",
];

const WORKER_FAQS: Record<
  "home" | "dog" | "cat" | "vet" | "grooming" | "shop",
  Array<{ q: string; a: string }>
> = {
  home: [
    {
      q: "What pet products does The Happy Pets offer in Tirupati?",
      a: "The Happy Pets stocks dog food, cat food, pet treats, bird seed blends, rabbit and hamster supplies, and aquarium fish food and equipment in Tirupati. Every item in our catalog is sourced from recognized pet nutrition brands and available to order online across Tirupati.",
    },
    {
      q: "Can I book pet grooming in Tirupati through The Happy Pets?",
      a: "Yes. Visit the grooming page at thehappypets.in/grooming to choose your pet type, service option, and preferred date. Our grooming service covers bathing, brushing, nail trimming, and tick-care baths for dogs and cats across Tirupati.",
    },
    {
      q: "Which Tirupati areas do you deliver pet food to?",
      a: "We serve pet parents across Tirupati including Air Bypass Road, Bairagipattedda, Tiruchanoor, Renigunta Road, Balaji Colony, Alipiri, Korlagunta, MR Palli, SV Nagar, TUDA Road, KT Road, and Padmavathi Puram.",
    },
  ],
  dog: [
    {
      q: "Where can I buy genuine dog food in Tirupati with home delivery?",
      a: "You can buy genuine dog food online at The Happy Pets (thehappypets.in/dog-food-tirupati) with local delivery across Tirupati. We stock puppy starter diets, adult dry kibble, wet gravies, and healthy dog treats from trusted brands with live stock visibility and clear INR pricing.",
    },
    {
      q: "Which dog food brands are available in Tirupati?",
      a: "The Happy Pets stocks leading dog food and treat brands including Royal Canin, Acana, Drools, Farmina, Pedigree, Chip Chops, Gnawlers, JerHigh, Himalaya, KONG, and Trixie. Availability updates live on our product pages so you only order items currently in stock.",
    },
    {
      q: "What is the best food for puppies versus adult dogs in Tirupati's warm climate?",
      a: "Puppies need calorie-dense, protein-rich starter or puppy formulas with balanced calcium and DHA for growth, fed 3 to 4 smaller meals daily. Adult dogs do well on maintenance dry or wet diets split into two meals, paired with fresh clean water throughout Tirupati's hot weather.",
    },
    {
      q: "How much dry dog food should I feed my dog per day?",
      a: "Daily dog food portions depend on body weight, age, and activity level. As a general guide, small breeds (5–10 kg) typically eat 100–175 g daily, medium breeds (10–25 kg) need 175–350 g, and large breeds (25–40 kg) need 350–500 g. Always check your brand's feeding table.",
    },
    {
      q: "Do you stock dog treats and dental chews in Tirupati?",
      a: "Yes. We carry meaty dog treats, chicken and codfish rolls, calcium bones, and training rewards from brands like Chip Chops, JerHigh, and Gnawlers. Treats should make up no more than 10% of your dog's daily calorie intake alongside a complete balanced meal.",
    },
  ],
  cat: [
    {
      q: "Where can I buy cat food and kitten nutrition in Tirupati?",
      a: "The Happy Pets (thehappypets.in/cat-food-tirupati) stocks adult cat food, kitten dry and wet pouches, creamy treats, and cat litter for delivery across Tirupati. Browse live inventory with transparent INR pricing and brand filters before adding items to your cart.",
    },
    {
      q: "Which cat food brands are stocked in Tirupati?",
      a: "We stock popular cat food, treat, and litter brands including Royal Canin, Whiskas, Me-O, Sheba, Felix, Purepet, Temptations, Ciao Churu, Catit, Sanicat, and Pets Empire. You can check current stock status and pack sizes directly on each product page.",
    },
    {
      q: "How should I transition my kitten from milk to solid cat food?",
      a: "Start around 4 weeks of age by mixing warm water or kitten milk replacer with soft wet kitten food to form a gruel. Gradually reduce liquid over 2 to 3 weeks while introducing small kitten kibble so your kitten's digestion adjusts smoothly without upset.",
    },
    {
      q: "Is wet food or dry food better for cats in Tirupati?",
      a: "A mixed diet of wet and dry cat food works well in Tirupati's warm climate. Wet food pouches and purees boost daily hydration and support urinary tract health, while dry kibble helps keep feeding convenient and encourages crunching. Always provide fresh drinking water.",
    },
    {
      q: "Do you sell cat litter and feline toys in Tirupati?",
      a: "Yes. Alongside cat dry and wet food, The Happy Pets carries cat litter options such as Sanicat and interactive feline toys including Catit play circuits. Everything can be ordered together in a single Tirupati delivery.",
    },
  ],
  vet: [
    {
      q: "What temperature is a fever in dogs?",
      a: "A normal dog body temperature ranges between 101°F and 102.5°F (38.3°C to 39.2°C). A reading above 103°F (39.4°C) is generally considered a fever, and 106°F (41.1°C) or higher is an emergency requiring immediate veterinary care in Tirupati.",
    },
    {
      q: "What are the early warning signs of tick fever in dogs?",
      a: "Common early signs of tick fever include sudden lethargy, loss of appetite, persistent fever, pale gums, dark urine, or reluctance to walk. In warm regions like Tirupati, regular tick prevention and prompt veterinary blood testing are essential if these symptoms appear.",
    },
    {
      q: "When should puppies get their first vaccinations and deworming?",
      a: "Puppies typically begin deworming at 2 to 4 weeks of age, followed by core vaccinations starting around 6 to 8 weeks with boosters every 3 to 4 weeks until 16 weeks old. A licensed veterinarian will tailor the exact schedule to your puppy's health.",
    },
    {
      q: "Is the Pet Care Hub Health Checker a substitute for a vet visit?",
      a: "No. The Happy Pets Pet Care Hub provides educational nutrition guidance, feeding calculators, and general wellness checklists only. It is not a medical diagnosis or prescription service—always consult a qualified veterinarian in Tirupati for illness, injury, or emergencies.",
    },
    {
      q: "How can I prevent ticks and fleas during summer and monsoon in Tirupati?",
      a: "Inspect your pet's ears, paws, and neck after every outdoor walk, wash bedding weekly in warm water, and follow a veterinarian-recommended tick-prevention routine. Regular brushing and timely tick-care baths also reduce infestation risk significantly.",
    },
  ],
  grooming: [
    {
      q: "What pet grooming services are available in Tirupati?",
      a: "The Happy Pets offers grooming appointments covering gentle bathing, blow-drying and coat brushing, nail trimming, ear cleaning, haircut styling, and tick-care baths for dogs and cats. Choose the service suited to your pet's coat and comfort level when booking online.",
    },
    {
      q: "How often should I get my dog bathed and groomed?",
      a: "Short-haired dogs usually do well with a bath every 3 to 4 weeks, while long-haired or double-coated breeds benefit from brushing several times a week and professional grooming every 4 to 6 weeks. Adjust frequency if your pet plays outdoors often.",
    },
    {
      q: "Do you offer tick-care baths for dogs in Tirupati?",
      a: "Yes. Tick-care baths are available as part of our grooming options to help soothe the skin and support external parasite control alongside regular coat checks and veterinarian-approved preventive care.",
    },
    {
      q: "How do I book a pet grooming slot in Tirupati?",
      a: "Visit thehappypets.in/grooming, select your pet type, pick your preferred grooming service and date, and submit the booking form. Our team follows up to confirm your slot and share simple preparation tips.",
    },
    {
      q: "Should I prepare my pet before a grooming appointment?",
      a: "Give your pet a short walk for a bathroom break beforehand, avoid heavy meals right before the session, and share any skin sensitivities, mats, or anxiety triggers during booking so the grooming session stays calm and comfortable.",
    },
  ],
  shop: [
    {
      q: "What makes The Happy Pets a convenient pet shop in Tirupati?",
      a: "The Happy Pets combines an online pet food and accessories storefront with grooming booking and pet care guides in one place. Pet parents in Tirupati can browse live stock across dogs, cats, birds, rabbits, hamsters, and fish without visiting multiple stores.",
    },
    {
      q: "Which neighborhoods in Tirupati do you serve?",
      a: "We serve Air Bypass Road, Bairagipattedda, Tiruchanoor, Renigunta Road, Balaji Colony, Alipiri, Korlagunta, MR Palli, SV Nagar, TUDA Road, KT Road, Padmavathi Puram, and surrounding Tirupati neighborhoods.",
    },
    {
      q: "What categories of pet supplies are stocked?",
      a: "Our catalog covers 7 core categories: Dog food and treats, Cat food and litter, dedicated Pet Treats, Fish food and aquarium supplies, Bird seed blends and millet sprays, Rabbit essentials, and Hamster bedding and small-pet nutrition.",
    },
    {
      q: "Are product prices and stock updated in real time?",
      a: "Yes. Every product page displays current INR pricing, applicable discounts, and live availability synced from our catalog database. Out-of-stock products are clearly marked so you can shop with confidence.",
    },
    {
      q: "How can I contact The Happy Pets for product recommendations?",
      a: "Visit thehappypets.in/customer/contact to reach our team for product recommendations, order help, or grooming queries. You can also explore our Pet Care Hub at thehappypets.in/pet-care for feeding guides and wellness resources.",
    },
  ],
};

type SeoProductRow = {
  id?: string | null;
  slug?: string | null;
  name?: string | null;
  brand?: string | null;
  description?: string | null;
  price_inr?: number | null;
  discount?: number | null;
  stock_quantity?: number | null;
  images?: string[] | null;
  updated_at?: string | null;
  created_at?: string | null;
  category?: { name?: string | null; slug?: string | null } | Array<{ name?: string | null; slug?: string | null }> | null;
};

type PageSeoMeta = {
  title: string;
  description: string;
  canonical: string;
  h1: string;
  intro: string;
  faqs?: Array<{ q: string; a: string }>;
  ogType?: "website" | "product";
  ogImage?: string;
  jsonLd: Array<Record<string, unknown>>;
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function buildRobotsTxt(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /superadmin",
    "Disallow: /superadmin/",
    "Disallow: /api/",
    "Disallow: /cart",
    "Disallow: /checkout",
    "Disallow: /orders",
    "Disallow: /profile",
    "Disallow: /login",
    "",
    "User-agent: Googlebot",
    "Allow: /",
    "",
    "User-agent: Bingbot",
    "Allow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: ChatGPT-User",
    "Allow: /",
    "",
    "User-agent: PerplexityBot",
    "Allow: /",
    "",
    "User-agent: ClaudeBot",
    "Allow: /",
    "",
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
}

function buildLlmsTxt(): string {
  return [
    "# The Happy Pets (thehappypets.in)",
    "",
    "> The Happy Pets is a pet food, treats, accessories, and grooming store serving pet parents in Tirupati, Andhra Pradesh, India — covering dogs, cats, birds, rabbits, hamsters, and aquarium fish.",
    "",
    "## Tirupati Local Guides & Landing Pages",
    `- [Pet Shop in Tirupati](${SITE_ORIGIN}/pet-shop-tirupati): Full online pet store hub serving Tirupati neighborhoods`,
    `- [Dog Food in Tirupati](${SITE_ORIGIN}/dog-food-tirupati): Puppy starters, adult kibble, wet food, treats & feeding table`,
    `- [Cat Food in Tirupati](${SITE_ORIGIN}/cat-food-tirupati): Kitten nutrition, adult cat food, litter & feeding table`,
    `- [Pet Grooming in Tirupati](${SITE_ORIGIN}/pet-grooming-tirupati): Dog & cat bath, haircut, nail trim & tick-care bath`,
    `- [Vet Care Guidance in Tirupati](${SITE_ORIGIN}/vet-care-tirupati): Tick fever awareness, fever checks & vaccination timelines`,
    "",
    "## Key Pages",
    `- [Home](${SITE_ORIGIN}/): Main storefront for dog, cat, bird, rabbit, hamster, and fish essentials in Tirupati`,
    `- [Dog Food & Supplies](${SITE_ORIGIN}/category/dog): Dog dry food, wet food, treats, and daily essentials`,
    `- [Cat Food & Supplies](${SITE_ORIGIN}/category/cat): Cat dry food, wet food, litter, and kitten nutrition`,
    `- [Pet Treats](${SITE_ORIGIN}/category/treats): Biscuits, jerkies, purees, and training treats`,
    `- [Fish & Aquarium](${SITE_ORIGIN}/category/fish): Fish feed, water conditioners, and aquarium essentials`,
    `- [Birds](${SITE_ORIGIN}/category/birds): Seed blends, millet sprays, and daily bird nutrition`,
    `- [Rabbit Supplies](${SITE_ORIGIN}/category/rabbit): Rabbit essentials, ropes, belts, and combos`,
    `- [Hamster Supplies](${SITE_ORIGIN}/category/hamster): Small-animal bedding, treats, and nutrition`,
    `- [Pet Grooming in Tirupati](${SITE_ORIGIN}/grooming): Book pet grooming sessions`,
    `- [Pet Care Hub](${SITE_ORIGIN}/pet-care): Nutrition guides, feeding calculators, and pet care advice`,
    `- [Contact](${SITE_ORIGIN}/customer/contact): Reach The Happy Pets team`,
    "",
    "## Machine-Readable Resources",
    `- [Sitemap](${SITE_ORIGIN}/sitemap.xml): Canonical XML sitemap with active categories and product slug URLs`,
    `- [Full Catalog Summary](${SITE_ORIGIN}/llms-full.txt): Extended list of active categories, stocked brands, and products`,
    `- [Robots](${SITE_ORIGIN}/robots.txt): Crawler directives`,
    "",
  ].join("\n");
}

function getEffectiveCategorySlug(cat: { slug?: string | null; name?: string | null }): string | null {
  const raw = typeof cat.slug === "string" ? cat.slug.trim().toLowerCase() : "";
  if (!raw || EXCLUDED_CATEGORY_SLUGS.has(raw)) return null;
  return raw;
}

function getProductLastmod(product: SeoProductRow): string | undefined {
  const ts =
    (typeof product.updated_at === "string" && product.updated_at.trim()) ||
    (typeof product.created_at === "string" && product.created_at.trim()) ||
    "";
  return /^\d{4}-\d{2}-\d{2}/.test(ts) ? ts.slice(0, 10) : undefined;
}

async function buildSitemapXml(env: WorkerEnv): Promise<string> {
  const seen = new Set<string>();
  const urls: string[] = [];

  const pushUrl = (path: string, changefreq: string, priority: string, lastmod?: string): void => {
    const loc = `${SITE_ORIGIN}${path}`;
    if (seen.has(loc)) return;
    seen.add(loc);
    const lines = [
      "  <url>",
      `    <loc>${escapeXml(loc)}</loc>`,
      ...(lastmod ? [`    <lastmod>${escapeXml(lastmod)}</lastmod>`] : []),
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      "  </url>",
    ];
    urls.push(lines.join("\n"));
  };

  for (const route of STATIC_SITEMAP_ROUTES) {
    pushUrl(route.path, route.changefreq, route.priority);
  }

  try {
    const [categoriesRes, products] = await Promise.all([
      getOrSetCache(env, CACHE_KEYS.categories, 900, () => fetchPublicCategoriesPayload(env)),
      fetchSupabasePublicRest<SeoProductRow[]>(
        env,
        "products?select=id,slug,updated_at,created_at&is_active=eq.true&order=name.asc",
      ),
    ]);

    const categories = Array.isArray(categoriesRes.value)
      ? (categoriesRes.value as Array<{ slug?: string | null; name?: string | null }>)
      : [];
    for (const cat of categories) {
      const slug = getEffectiveCategorySlug(cat);
      if (slug) {
        pushUrl(`/category/${encodeURIComponent(slug)}`, "weekly", "0.8");
      }
    }

    for (const product of Array.isArray(products) ? products : []) {
      const slug = typeof product.slug === "string" && product.slug.trim() ? product.slug.trim() : null;
      if (!slug || UUID_REGEX.test(slug)) continue;
      pushUrl(`/product/${encodeURIComponent(slug)}`, "weekly", "0.7", getProductLastmod(product));
    }
  } catch {
    // Serve static canonical routes even if upstream catalog lookup temporarily fails.
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

async function buildLlmsFullTxt(env: WorkerEnv): Promise<string> {
  const lines: string[] = [buildLlmsTxt().trimEnd()];

  try {
    const [categoriesRes, products] = await Promise.all([
      getOrSetCache(env, CACHE_KEYS.categories, 900, () => fetchPublicCategoriesPayload(env)),
      fetchSupabasePublicRest<SeoProductRow[]>(
        env,
        "products?select=id,slug,name,brand,price_inr&is_active=eq.true&order=name.asc",
      ),
    ]);

    const categories = Array.isArray(categoriesRes.value)
      ? (categoriesRes.value as Array<{ name?: string | null; slug?: string | null }>)
      : [];
    const validCategories = categories.filter((c) => getEffectiveCategorySlug(c) !== null);
    if (validCategories.length > 0) {
      lines.push("", "## Categories");
      for (const cat of validCategories) {
        const name = typeof cat.name === "string" ? cat.name.trim() : "";
        const slug = getEffectiveCategorySlug(cat);
        if (!name || !slug) continue;
        lines.push(`- [${name}](${SITE_ORIGIN}/category/${encodeURIComponent(slug)})`);
      }
    }

    const productRows = Array.isArray(products) ? products : [];

    const brands = [...new Set(productRows.map((p) => (typeof p.brand === "string" ? p.brand.trim() : "")).filter(Boolean))].sort();
    if (brands.length > 0) {
      lines.push("", "## Stocked Brands", brands.join(", "));
    }

    if (productRows.length > 0) {
      lines.push("", "## Active Products");
      for (const product of productRows.slice(0, 200)) {
        const slug = typeof product.slug === "string" ? product.slug.trim() : "";
        const name = typeof product.name === "string" ? product.name.trim() : "";
        if (!slug || !name || UUID_REGEX.test(slug)) continue;
        const brand = typeof product.brand === "string" && product.brand.trim() ? ` (${product.brand.trim()})` : "";
        const price =
          typeof product.price_inr === "number" && Number.isFinite(product.price_inr)
            ? ` - INR ${product.price_inr}`
            : "";
        lines.push(`- [${name}](${SITE_ORIGIN}/product/${encodeURIComponent(slug)})${brand}${price}`);
      }
    }
  } catch {
    // Keep base llms.txt content if catalog lookup fails.
  }

  lines.push("");
  return lines.join("\n");
}

function buildLocalBusinessSchema(
  canonical: string,
  seoSettings?: SiteSeoSettings | null,
): Record<string, unknown> {
  const clean = (v?: string | null): string | null =>
    typeof v === "string" && v.trim() ? v.trim() : null;

  const street = clean(seoSettings?.street_address);
  const area = clean(seoSettings?.area_neighborhood);
  const city = clean(seoSettings?.city) ?? "Tirupati";
  const region = clean(seoSettings?.state) ?? "Andhra Pradesh";
  const postalCode = clean(seoSettings?.postal_code);
  const phone = clean(seoSettings?.phone);
  const email = clean(seoSettings?.support_email);
  const openingHours = clean(seoSettings?.opening_hours);
  const mapsUrl = clean(seoSettings?.google_maps_url);

  const sameAs = [
    clean(seoSettings?.google_business_profile_url),
    clean(seoSettings?.instagram_url),
    clean(seoSettings?.facebook_url),
    clean(seoSettings?.justdial_url),
    clean(seoSettings?.youtube_url),
  ].filter((u): u is string => Boolean(u));

  const streetFull = [street, area].filter(Boolean).join(", ");
  const hasAddress = Boolean(streetFull || postalCode);

  return {
    "@context": "https://schema.org",
    "@type": "PetStore",
    name: clean(seoSettings?.business_name) ?? SITE_NAME,
    url: canonical,
    ...(hasAddress
      ? {
          address: {
            "@type": "PostalAddress",
            ...(streetFull ? { streetAddress: streetFull } : {}),
            addressLocality: city,
            addressRegion: region,
            ...(postalCode ? { postalCode } : {}),
            addressCountry: "IN",
          },
        }
      : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(email ? { email } : {}),
    ...(openingHours ? { openingHours } : {}),
    ...(mapsUrl ? { hasMap: mapsUrl } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    areaServed: [
      {
        "@type": "City",
        name: city,
        containedInPlace: {
          "@type": "State",
          name: region,
        },
      },
      ...TIRUPATI_NEIGHBORHOODS.map((name) => ({
        "@type": "Place",
        name: `${name}, Tirupati`,
      })),
    ],
    description:
      "Pet food, treats, accessories, and grooming services in Tirupati for dogs, cats, birds, rabbits, hamsters, and aquarium fish.",
  };
}

function buildWebSiteSchema(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_ORIGIN}/`,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_ORIGIN}/?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

function buildFaqSchema(faqs: Array<{ q: string; a: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

const CATEGORY_SEO_MAP: Record<string, { title: string; description: string; h1: string; intro: string }> = {
  dog: {
    title: "Dog Food, Treats & Supplies in Tirupati | The Happy Pets",
    description:
      "Shop dog dry food, wet food, puppy nutrition, treats, and daily essentials in Tirupati from trusted brands at The Happy Pets.",
    h1: "Dog Food & Supplies in Tirupati",
    intro: "Browse high-protein dry food, wet gravies, puppy starter diets, and healthy dog treats delivered across Tirupati.",
  },
  cat: {
    title: "Cat Food, Litter & Supplies in Tirupati | The Happy Pets",
    description:
      "Buy cat dry food, wet pouches, kitten formulas, treats, and feline care essentials in Tirupati at The Happy Pets.",
    h1: "Cat Food & Supplies in Tirupati",
    intro: "Explore adult cat food, kitten nutrition, tuna purees, and daily cat care essentials in Tirupati.",
  },
  treats: {
    title: "Pet Treats & Training Rewards in Tirupati | The Happy Pets",
    description:
      "Shop dog and cat treats, biscuits, jerkies, purees, and calcium bones in Tirupati at The Happy Pets.",
    h1: "Pet Treats in Tirupati",
    intro: "Healthy biscuits, meaty jerkies, purees, and training rewards for dogs, cats, and small pets in Tirupati.",
  },
  fish: {
    title: "Fish Food & Aquarium Supplies in Tirupati | The Happy Pets",
    description:
      "Buy balanced aquarium fish feed, water conditioners, air pumps, and tank essentials in Tirupati at The Happy Pets.",
    h1: "Fish Food & Aquarium Supplies in Tirupati",
    intro: "Balanced fish food, water care, and aquarium staples for healthy home tanks in Tirupati.",
  },
  birds: {
    title: "Bird Food, Seed Blends & Supplies in Tirupati | The Happy Pets",
    description:
      "Shop organic millet sprays, seed blends, and daily nutrition for pet birds in Tirupati at The Happy Pets.",
    h1: "Bird Food & Supplies in Tirupati",
    intro: "Nutrient-rich seed mixes, millet sprays, and plumage support essentials for pet birds in Tirupati.",
  },
  rabbit: {
    title: "Rabbit Supplies, Ropes, Belts & Combos in Tirupati | The Happy Pets",
    description:
      "Explore rabbit essentials, durable ropes, belts, and everyday pet combos in Tirupati at The Happy Pets.",
    h1: "Rabbit & Combo Supplies in Tirupati",
    intro: "Play-ready ropes, sturdy belts, and everyday pet essentials available in Tirupati.",
  },
  hamster: {
    title: "Hamster Food, Bedding & Small Pet Supplies in Tirupati | The Happy Pets",
    description:
      "Buy soft wood-shavings bedding, compact nutrition, and treats for hamsters and small pets in Tirupati.",
    h1: "Hamster & Small Pet Supplies in Tirupati",
    intro: "Comfortable bedding, compact nutrition, and gentle care essentials for small pets in Tirupati.",
  },
};

function getStaticPageSeo(
  pathname: string,
  seoSettings?: SiteSeoSettings | null,
): PageSeoMeta | null {
  if (pathname === "/") {
    const canonical = `${SITE_ORIGIN}/`;
    return {
      title: "The Happy Pets Tirupati | Pet Food, Treats & Grooming",
      description:
        "Order dog food, cat food, bird seed, rabbit & hamster essentials, aquarium fish supplies, and book pet grooming in Tirupati at The Happy Pets.",
      canonical,
      h1: "The Happy Pets — Pet Food, Treats & Grooming in Tirupati",
      intro:
        "Trusted nutrition, treats, accessories, and grooming care for dogs, cats, birds, rabbits, hamsters, and fish in Tirupati, Andhra Pradesh.",
      faqs: WORKER_FAQS.home,
      jsonLd: [
        buildWebSiteSchema(),
        buildLocalBusinessSchema(canonical, seoSettings),
        buildFaqSchema(WORKER_FAQS.home),
      ],
    };
  }

  if (pathname === "/dog-food-tirupati") {
    const canonical = `${SITE_ORIGIN}/dog-food-tirupati`;
    return {
      title: "Dog Food & Puppy Treats in Tirupati | The Happy Pets",
      description:
        "Buy genuine dog food, puppy starter diets, wet gravies, and dog treats in Tirupati from trusted brands with live stock and local delivery.",
      canonical,
      h1: "Dog Food & Puppy Treats in Tirupati",
      intro:
        "Order genuine puppy starter diets, adult dry kibble, wet gravies, and healthy dog treats online at The Happy Pets with local delivery across Tirupati.",
      faqs: WORKER_FAQS.dog,
      jsonLd: [
        buildLocalBusinessSchema(canonical, seoSettings),
        buildFaqSchema(WORKER_FAQS.dog),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Dog Food in Tirupati", item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname === "/cat-food-tirupati") {
    const canonical = `${SITE_ORIGIN}/cat-food-tirupati`;
    return {
      title: "Cat Food, Kitten Nutrition & Litter in Tirupati",
      description:
        "Shop adult cat food, kitten dry & wet pouches, cat treats, and litter in Tirupati from trusted brands with live stock at The Happy Pets.",
      canonical,
      h1: "Cat Food, Kitten Nutrition & Litter in Tirupati",
      intro:
        "Browse balanced adult cat kibble, kitten growth formulas, hydrating wet food pouches, creamy treats, and cat litter delivered across Tirupati.",
      faqs: WORKER_FAQS.cat,
      jsonLd: [
        buildLocalBusinessSchema(canonical, seoSettings),
        buildFaqSchema(WORKER_FAQS.cat),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Cat Food in Tirupati", item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname === "/vet-care-tirupati") {
    const canonical = `${SITE_ORIGIN}/vet-care-tirupati`;
    return {
      title: "Pet Health Checks & Vet Care Guidance in Tirupati",
      description:
        "Educational pet care guidance for Tirupati pet parents: tick fever awareness, fever temperature checks, puppy/kitten vaccination & deworming timelines.",
      canonical,
      h1: "Veterinary Guidance, Pet Health Checks & Care in Tirupati",
      intro:
        "Educational reference guides on tick fever awareness, body temperature checks, puppy and kitten deworming, and vaccination schedules for Tirupati pet parents.",
      faqs: WORKER_FAQS.vet,
      jsonLd: [
        buildLocalBusinessSchema(canonical, seoSettings),
        {
          "@context": "https://schema.org",
          "@type": "VeterinaryCare",
          name: `${SITE_NAME} Pet Care Guidance`,
          url: canonical,
          areaServed: { "@type": "City", name: "Tirupati" },
          description:
            "Educational pet nutrition, tick fever awareness, and wellness reference guidance for pet parents in Tirupati.",
        },
        buildFaqSchema(WORKER_FAQS.vet),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Vet Care Guidance in Tirupati", item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname === "/pet-grooming-tirupati") {
    const canonical = `${SITE_ORIGIN}/pet-grooming-tirupati`;
    return {
      title: "Pet Grooming, Dog Bath & Tick Care in Tirupati",
      description:
        "Book gentle pet grooming in Tirupati: dog & cat bathing, haircuts, nail trimming, ear cleaning, and tick-care baths online at The Happy Pets.",
      canonical,
      h1: "Pet Grooming, Dog Bath & Tick Care in Tirupati",
      intro:
        "Keep your dog or cat clean, comfortable, and tick-free with gentle grooming sessions in Tirupati booked online at The Happy Pets.",
      faqs: WORKER_FAQS.grooming,
      jsonLd: [
        buildLocalBusinessSchema(canonical, seoSettings),
        buildFaqSchema(WORKER_FAQS.grooming),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Pet Grooming in Tirupati", item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname === "/pet-shop-tirupati") {
    const canonical = `${SITE_ORIGIN}/pet-shop-tirupati`;
    return {
      title: "Pet Shop & Online Supplies in Tirupati | The Happy Pets",
      description:
        "The Happy Pets is your online pet shop in Tirupati for dog food, cat food, treats, birds, rabbits, hamsters, fish supplies, and pet grooming.",
      canonical,
      h1: "The Happy Pets — Online Pet Shop & Supplies in Tirupati",
      intro:
        "Shop live pet nutrition, treat, bedding, and aquarium products across 7 categories with online grooming booking and nutrition guides in Tirupati.",
      faqs: WORKER_FAQS.shop,
      jsonLd: [
        buildLocalBusinessSchema(canonical, seoSettings),
        buildFaqSchema(WORKER_FAQS.shop),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: "Pet Shop in Tirupati", item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname.startsWith("/category/")) {
    const slug = pathname.slice("/category/".length).split("/")[0]?.trim().toLowerCase() ?? "";
    const meta = CATEGORY_SEO_MAP[slug];
    if (!meta) return null;
    const canonical = `${SITE_ORIGIN}/category/${encodeURIComponent(slug)}`;
    return {
      title: meta.title,
      description: meta.description,
      canonical,
      h1: meta.h1,
      intro: meta.intro,
      jsonLd: [
        buildLocalBusinessSchema(canonical),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
            { "@type": "ListItem", position: 2, name: meta.h1, item: canonical },
          ],
        },
      ],
    };
  }

  if (pathname === "/grooming") {
    const canonical = `${SITE_ORIGIN}/grooming`;
    return {
      title: "Pet Grooming Services in Tirupati | Book Online — The Happy Pets",
      description:
        "Book bath, coat brushing, nail trimming, and full pet grooming sessions for dogs and cats in Tirupati with The Happy Pets.",
      canonical,
      h1: "Pet Grooming in Tirupati",
      intro: "Schedule gentle bathing, brushing, and hygiene grooming appointments for your dogs and cats in Tirupati.",
      jsonLd: [
        buildLocalBusinessSchema(canonical),
        buildFaqSchema([
          {
            q: "How do I book pet grooming in Tirupati?",
            a: "Select your pet type, preferred grooming service, and date on thehappypets.in/grooming to submit your booking.",
          },
        ]),
      ],
    };
  }

  if (pathname === "/pet-care") {
    const canonical = `${SITE_ORIGIN}/pet-care`;
    return {
      title: "Pet Care Hub & Feeding Guides in Tirupati | The Happy Pets",
      description:
        "Explore pet nutrition guides, daily feeding calculators, and wellness resources for dogs, cats, birds, rabbits, and hamsters in Tirupati.",
      canonical,
      h1: "Pet Care Hub & Nutrition Guides",
      intro: "Practical feeding guidelines, life-stage nutrition tips, and care resources for pet parents in Tirupati.",
      jsonLd: [
        buildLocalBusinessSchema(canonical),
        {
          "@context": "https://schema.org",
          "@type": "VeterinaryCare",
          name: `${SITE_NAME} Pet Care Hub`,
          url: canonical,
          areaServed: { "@type": "City", name: "Tirupati" },
          description: "Pet nutrition and wellness guidance for pet parents in Tirupati.",
        },
      ],
    };
  }

  if (pathname === "/customer/contact") {
    const canonical = `${SITE_ORIGIN}/customer/contact`;
    return {
      title: "Contact The Happy Pets | Pet Store Support in Tirupati",
      description: "Get in touch with The Happy Pets team for product inquiries, order support, and grooming assistance in Tirupati.",
      canonical,
      h1: "Contact The Happy Pets",
      intro: "Reach our team for pet food recommendations, order assistance, and grooming inquiries in Tirupati.",
      jsonLd: [buildLocalBusinessSchema(canonical)],
    };
  }

  return null;
}

function buildProductPageSeo(product: SeoProductRow, slug: string): PageSeoMeta {
  const name = (product.name ?? "Pet Product").trim();
  const brand = (product.brand ?? "").trim();
  const rawDesc = (product.description ?? "").replace(/\s+/g, " ").trim();
  const description = rawDesc
    ? rawDesc.slice(0, 155)
    : `Buy ${name}${brand ? ` by ${brand}` : ""} online in Tirupati at The Happy Pets.`;
  const canonical = `${SITE_ORIGIN}/product/${encodeURIComponent(slug)}`;
  const rawImages = Array.isArray(product.images) ? product.images.filter((u): u is string => typeof u === "string" && u.trim().length > 0) : [];
  const primaryImage = rawImages[0];

  const basePrice = Number(product.price_inr ?? 0);
  const discountPct = Number(product.discount ?? 0);
  const finalPrice =
    discountPct > 0 && discountPct < 100
      ? Math.round(basePrice * (1 - discountPct / 100))
      : basePrice;
  const inStock = Number(product.stock_quantity ?? 0) > 0;

  const categoryObj = Array.isArray(product.category) ? product.category[0] : product.category;
  const categoryName = typeof categoryObj?.name === "string" && categoryObj.name.trim() ? categoryObj.name.trim() : null;
  const categorySlug = typeof categoryObj?.slug === "string" && categoryObj.slug.trim() ? categoryObj.slug.trim().toLowerCase() : null;

  const productSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    url: canonical,
    ...(typeof product.id === "string" && product.id.trim() ? { sku: product.id.trim() } : {}),
    ...(primaryImage ? { image: rawImages } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    offers: {
      "@type": "Offer",
      url: canonical,
      priceCurrency: "INR",
      price: finalPrice,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      areaServed: "Tirupati, Andhra Pradesh",
      seller: {
        "@type": "Organization",
        name: SITE_NAME,
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "IN",
          addressRegion: "AP",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 2,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnShippingFees",
      },
    },
  };

  const breadcrumbs: Array<Record<string, unknown>> = [
    { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
  ];
  if (categoryName && categorySlug && !EXCLUDED_CATEGORY_SLUGS.has(categorySlug)) {
    breadcrumbs.push({
      "@type": "ListItem",
      position: 2,
      name: categoryName,
      item: `${SITE_ORIGIN}/category/${encodeURIComponent(categorySlug)}`,
    });
  }
  breadcrumbs.push({
    "@type": "ListItem",
    position: breadcrumbs.length + 1,
    name,
    item: canonical,
  });

  return {
    title: `${name} | Buy in Tirupati — ${SITE_NAME}`,
    description,
    canonical,
    h1: name,
    intro: description,
    ogType: "product",
    ogImage: primaryImage,
    jsonLd: [
      productSchema,
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbs,
      },
    ],
  };
}

function injectSeoWithHtmlRewriter(response: Response, meta: PageSeoMeta): Response {
  const headTags = [
    `<link rel="canonical" href="${escapeHtmlAttr(meta.canonical)}" />`,
    `<meta name="geo.region" content="IN-AP" />`,
    `<meta name="geo.placename" content="Tirupati" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.canonical)}" />`,
    `<meta property="og:type" content="${meta.ogType ?? "website"}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    ...(meta.ogImage ? [`<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`] : []),
    `<meta name="twitter:card" content="${meta.ogImage ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    ...(meta.ogImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImage)}" />`] : []),
    ...meta.jsonLd.map(
      (schema) => `<script type="application/ld+json">${safeJsonLd(schema)}</script>`,
    ),
  ].join("\n    ");

  const faqHtml =
    meta.faqs && meta.faqs.length > 0
      ? meta.faqs
          .map(
            (f) =>
              `<article><h2>${escapeXml(f.q)}</h2><p>${escapeXml(f.a)}</p></article>`,
          )
          .join("")
      : "";

  const seoRootFallback = `<div data-seo-ssr="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap"><h1>${escapeXml(meta.h1)}</h1><p>${escapeXml(meta.intro)}</p>${faqHtml}</div>`;

  const rewriter = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on("head", {
      element(el) {
        el.append(`\n    ${headTags}\n  `, { html: true });
      },
    })
    .on("#root", {
      element(el) {
        el.setInnerContent(seoRootFallback, { html: true });
      },
    });

  return rewriter.transform(response);
}

async function serveWithEdgeCache(
  request: Request,
  ctx: ExecutionContext,
  handler: () => Promise<Response>,
): Promise<Response> {
  const edgeCache = (caches as unknown as { default?: Cache }).default;
  if (!edgeCache) {
    return handler();
  }

  const cacheKey = new Request(new URL(request.url).toString(), { method: "GET" });
  const cached = await edgeCache.match(cacheKey);
  if (cached) {
    const res = new Response(cached.body, cached);
    res.headers.set("X-Edge-Cache", "HIT");
    return res;
  }

  const fresh = await handler();
  if (fresh.status === 200) {
    const toStore = fresh.clone();
    toStore.headers.set("X-Edge-Cache", "MISS");
    ctx.waitUntil(edgeCache.put(cacheKey, toStore));
  }
  return fresh;
}

async function purgeEdgeCatalogCache(origin: string, productId?: string): Promise<void> {
  const edgeCache = (caches as unknown as { default?: Cache }).default;
  if (!edgeCache) return;

  const paths = [
    "/api/catalog/products",
    "/api/catalog/categories",
    "/api/catalog/banners",
    "/api/catalog/pet-spotlights",
    "/api/catalog/companies",
    "/api/catalog/care-hub",
    ...(productId ? [`/api/catalog/products/${encodeURIComponent(productId)}`] : []),
  ];
  await Promise.all(paths.map((p) => edgeCache.delete(new Request(`${origin}${p}`, { method: "GET" }))));
}

async function handleMediaUpload(request: Request, env: WorkerEnv): Promise<Response> {
  const admin = await requireAdminUser(request, env);

  const rate = await checkRateLimit(env, "media-upload", admin.id, 30, 60);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many upload requests. Please try again shortly.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  if (!env.MEDIA_BUCKET) {
    throw new ApiError(500, "R2 MEDIA_BUCKET binding is not configured.");
  }

  const contentTypeHeader = request.headers.get("Content-Type") ?? "";
  if (!contentTypeHeader.toLowerCase().includes("multipart/form-data")) {
    throw new ApiError(400, "Expected multipart/form-data request.");
  }

  const formData = await request.formData();
  const rawFolder = String(formData.get("folder") ?? formData.get("entityType") ?? "").trim().toLowerCase();
  if (!ALLOWED_MEDIA_FOLDERS.has(rawFolder)) {
    throw new ApiError(
      400,
      `Invalid folder. Allowed values: ${Array.from(ALLOWED_MEDIA_FOLDERS).join(", ")}.`,
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    throw new ApiError(400, "Missing image file in 'file' field.");
  }

  if (fileEntry.size === 0) {
    throw new ApiError(400, "Uploaded file is empty.");
  }

  if (fileEntry.size > MAX_MEDIA_SIZE_BYTES) {
    throw new ApiError(413, "File exceeds the 5 MB maximum upload size.");
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_MEDIA_SIZE_BYTES) {
    throw new ApiError(413, "File exceeds the 5 MB maximum upload size.");
  }

  const bytes = new Uint8Array(arrayBuffer);
  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    throw new ApiError(400, "Unsupported image format. Allowed: WebP, JPEG, PNG, AVIF.");
  }

  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const ext = extensionForMime(detectedMime);
  const key = `${rawFolder}/${yyyy}/${mm}/${crypto.randomUUID()}.${ext}`;

  await env.MEDIA_BUCKET.put(key, bytes, {
    httpMetadata: {
      contentType: detectedMime,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  const baseUrl = getR2PublicBaseUrl(env);
  return jsonResponse({
    url: `${baseUrl}/${key}`,
    key,
    contentType: detectedMime,
    size: bytes.byteLength,
  });
}

async function handleMediaDelete(request: Request, env: WorkerEnv): Promise<Response> {
  const admin = await requireAdminUser(request, env);

  const rate = await checkRateLimit(env, "media-delete", admin.id, 30, 60);
  if (!rate.allowed) {
    throw new ApiError(429, "Too many delete requests. Please try again shortly.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  if (!env.MEDIA_BUCKET) {
    throw new ApiError(500, "R2 MEDIA_BUCKET binding is not configured.");
  }

  const payload = (await request.json().catch(() => null)) as { key?: string; url?: string } | null;
  if (!payload) {
    throw new ApiError(400, "Expected JSON body with 'key' or 'url'.");
  }

  const r2BaseUrl = getR2PublicBaseUrl(env);
  const key = extractR2KeyFromInput(payload, r2BaseUrl);
  if (!key) {
    throw new ApiError(400, "Invalid R2 key or URL.");
  }

  await env.MEDIA_BUCKET.delete(key);

  return jsonResponse({
    deleted: true,
    key,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === "www.thehappypets.in") {
      return Response.redirect(`https://thehappypets.in${url.pathname}${url.search}`, 301);
    }
    const { pathname } = url;

    const handleRequest = async (): Promise<Response> => {
      if (pathname.startsWith("/api/")) {
        try {
          if (pathname === "/api/media/upload" && request.method === "POST") {
            return await handleMediaUpload(request, env);
          }

          if (pathname === "/api/media/delete" && request.method === "DELETE") {
            return await handleMediaDelete(request, env);
          }

          if (pathname === "/api/admin/storage-stats" && request.method === "GET") {
            return await handleStorageStats(request, env);
          }

          if (pathname === "/api/auth/send-whatsapp-otp" && request.method === "POST") {
            return await handleSendWhatsAppOtp(request, env);
          }

          if (pathname === "/api/auth/verify-whatsapp-otp" && request.method === "POST") {
            return await handleVerifyWhatsAppOtp(request, env);
          }

          if (pathname === "/api/notify/order-whatsapp" && request.method === "POST") {
            return await handleNotifyOrderWhatsApp(request, env);
          }

          if (pathname === "/api/notify/booking-whatsapp" && request.method === "POST") {
            return await handleNotifyBookingWhatsApp(request, env);
          }

          if (pathname === "/api/payments/config" && request.method === "GET") {
            return handlePaymentsConfig(env);
          }

          if (pathname === "/api/payments/create-order" && request.method === "POST") {
            return await handlePaymentsCreateOrder(request, env);
          }

          if (pathname === "/api/payments/verify-order" && request.method === "POST") {
            return await handlePaymentsVerifyOrder(request, env);
          }

          if (pathname === "/api/payments/webhook" && request.method === "POST") {
            return await handlePaymentsWebhook(request, env);
          }

          if (pathname === "/api/payments/refund" && request.method === "POST") {
            return await handlePaymentsRefund(request, env);
          }

          if (pathname === "/api/analytics/event" && request.method === "POST") {
            return await handleRecordAnalyticsEvent(request, env);
          }

          if (pathname === "/api/care-documents/submit" && request.method === "POST") {
            const res = await handleSubmitCareDocument(request, env);
            if (res.status === 201) {
              await purgeEdgeCatalogCache(url.origin);
            }
            return res;
          }

          if (pathname === "/api/admin/care-documents" && request.method === "GET") {
            const admin = await requireAdminUser(request, env);
            const docs = await adminSupabaseRequest<unknown[]>(
              env,
              admin.accessToken,
              "care_documents?select=*&order=created_at.desc&limit=200",
            );
            return jsonResponse({ documents: docs });
          }

          if (pathname.startsWith("/api/admin/care-documents/") && request.method === "PUT") {
            const admin = await requireAdminUser(request, env);
            const id = decodeURIComponent(pathname.slice("/api/admin/care-documents/".length)).trim();
            if (!id || id.includes("/")) throw new ApiError(400, "Invalid document id.");
            const body = (await request.json().catch(() => null)) as {
              status?: "pending_review" | "published" | "rejected";
              admin_notes?: string;
            } | null;
            if (!body) throw new ApiError(400, "Invalid JSON payload.");
            const patch: Record<string, unknown> = {};
            if (body.status && ["pending_review", "published", "rejected"].includes(body.status)) {
              patch.status = body.status;
            }
            if (typeof body.admin_notes === "string") {
              patch.admin_notes = body.admin_notes.trim() || null;
            }
            const updated = await adminSupabaseRequest<unknown[]>(
              env,
              admin.accessToken,
              `care_documents?id=eq.${encodeURIComponent(id)}`,
              {
                method: "PATCH",
                headers: { Prefer: "return=representation" },
                body: JSON.stringify(patch),
              },
            );
            await invalidateCatalogCache(env, { includeCareHub: true });
            await purgeEdgeCatalogCache(url.origin);
            return jsonResponse({ document: updated[0] ?? null });
          }

          if (pathname.startsWith("/api/admin/care-documents/") && request.method === "DELETE") {
            const admin = await requireAdminUser(request, env);
            const id = decodeURIComponent(pathname.slice("/api/admin/care-documents/".length)).trim();
            if (!id || id.includes("/")) throw new ApiError(400, "Invalid document id.");
            const existing = await adminSupabaseRequest<Array<{ pdf_key?: string | null }>>(
              env,
              admin.accessToken,
              `care_documents?select=id,pdf_key&id=eq.${encodeURIComponent(id)}&limit=1`,
            );
            const oldKey = existing[0]?.pdf_key?.trim() || null;
            await adminSupabaseRequest<void>(
              env,
              admin.accessToken,
              `care_documents?id=eq.${encodeURIComponent(id)}`,
              { method: "DELETE" },
            );
            await invalidateCatalogCache(env, { includeCareHub: true });
            await purgeEdgeCatalogCache(url.origin);
            if (oldKey && env.MEDIA_BUCKET) {
              await env.MEDIA_BUCKET.delete(oldKey).catch(() => undefined);
            }
            return jsonResponse({ deleted: true, id });
          }

        if (pathname === "/api/catalog/products" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.products, 300, () =>
              fetchPublicProductsPayload(env),
            );
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=300",
            });
          });
        }

        if (pathname.startsWith("/api/catalog/products/") && request.method === "GET") {
          const id = decodeURIComponent(pathname.slice("/api/catalog/products/".length)).trim();
          if (!id || id.includes("/")) {
            throw new ApiError(400, "Invalid product id.");
          }
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.product(id), 300, () =>
              fetchPublicProductByIdPayload(env, id),
            );
            if (!result.value.product) {
              return jsonResponse({ error: "Product not found." }, 404, {
                "X-Cache": result.cacheStatus,
              });
            }
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=300",
            });
          });
        }

        if (pathname === "/api/catalog/categories" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.categories, 900, () =>
              fetchPublicCategoriesPayload(env),
            );
            return jsonResponse({ categories: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=120, s-maxage=900",
            });
          });
        }

        if (pathname === "/api/catalog/banners" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.banners, 600, () =>
              fetchPublicBannersPayload(env),
            );
            return jsonResponse({ banners: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname === "/api/catalog/pet-spotlights" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.petSpotlights, 600, () =>
              fetchPublicPetSpotlightsPayload(env),
            );
            return jsonResponse({ spotlights: result.value }, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname === "/api/catalog/companies" && request.method === "GET") {
          return await serveWithEdgeCache(request, ctx, async () => {
            const result = await getOrSetCache(env, CACHE_KEYS.companies, 600, () =>
              fetchPublicCompaniesPayload(env),
            );
            return jsonResponse(result.value, 200, {
              "X-Cache": result.cacheStatus,
              "Cache-Control": "public, max-age=60, s-maxage=600",
            });
          });
        }

        if (pathname === "/api/catalog/personalized" && request.method === "GET") {
          const petTypeRaw = (url.searchParams.get("petType") ?? "").trim().toLowerCase();
          const lifeStageRaw = (url.searchParams.get("lifeStage") ?? "").trim().toLowerCase();
          const concernsRaw = (url.searchParams.get("concerns") ?? "")
            .split(",")
            .map((c) => c.trim().toLowerCase())
            .filter(Boolean)
            .sort();
          const validPetTypes = new Set(["dog", "cat", "bird", "rabbit", "hamster"]);
          const validStages = new Set(["puppy_kitten", "adult", "senior", "all"]);
          const petType = validPetTypes.has(petTypeRaw) ? petTypeRaw : null;
          const lifeStage = validStages.has(lifeStageRaw) ? lifeStageRaw : null;
          const sig = `${petType ?? "all"}:${lifeStage ?? "all"}:${concernsRaw.join(".") || "none"}`;

          const result = await getOrSetCache(
            env,
            CACHE_KEYS.personalized(sig),
            300,
            () => fetchPersonalizedCatalogPayload(env, { petType, lifeStage, concerns: concernsRaw }),
            CACHE_KEYS.personalizedIndex,
          );
          return jsonResponse(result.value, 200, {
            "X-Cache": result.cacheStatus,
            "Cache-Control": "public, max-age=30, s-maxage=120",
          });
        }

        if (pathname === "/api/catalog/care-hub" && request.method === "GET") {
          const petTypeRaw = (url.searchParams.get("petType") ?? "").trim().toLowerCase();
          const validPetTypes = new Set(["dog", "cat", "bird", "rabbit", "hamster"]);
          const petType = validPetTypes.has(petTypeRaw) ? petTypeRaw : null;
          const cacheKey = CACHE_KEYS.careHub(petType ?? "all");

          const result = await getOrSetCache(
            env,
            cacheKey,
            600,
            () => fetchPublicCareHubPayload(env, petType),
            CACHE_KEYS.careHubIndex,
          );
          return jsonResponse(result.value, 200, {
            "X-Cache": result.cacheStatus,
            "Cache-Control": "public, max-age=60, s-maxage=600",
          });
        }

        if (pathname === "/api/admin/companies" && request.method === "POST") {
          const admin = await requireAdminUser(request, env);
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body || typeof body.name !== "string" || !body.name.trim()) {
            throw new ApiError(400, "Company name is required.");
          }
          const name = body.name.trim();
          const slug =
            typeof body.slug === "string" && body.slug.trim()
              ? body.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-")
              : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const payload = {
            name,
            slug,
            logo_url: typeof body.logo_url === "string" && body.logo_url.trim() ? body.logo_url.trim() : null,
            logo_key: typeof body.logo_key === "string" && body.logo_key.trim() ? body.logo_key.trim() : null,
            description:
              typeof body.description === "string" && body.description.trim() ? body.description.trim() : null,
            supported_pet_types: Array.isArray(body.supported_pet_types)
              ? body.supported_pet_types.filter((t): t is string => typeof t === "string")
              : ["dog", "cat"],
            priority_rank: Number.isFinite(Number(body.priority_rank)) ? Math.round(Number(body.priority_rank)) : 100,
            is_featured: Boolean(body.is_featured),
            is_active: body.is_active !== false,
          };
          const created = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            "companies",
            {
              method: "POST",
              headers: { Prefer: "return=representation" },
              body: JSON.stringify(payload),
            },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true });
          await purgeEdgeCatalogCache(url.origin);
          return jsonResponse({ company: created[0] ?? null }, 201);
        }

        if (pathname.startsWith("/api/admin/companies/") && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const id = decodeURIComponent(pathname.slice("/api/admin/companies/".length)).trim();
          if (!id || id.includes("/")) throw new ApiError(400, "Invalid company id.");
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body) throw new ApiError(400, "Invalid JSON payload.");

          const existingRows = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?select=id,logo_key&id=eq.${encodeURIComponent(id)}&limit=1`,
          );
          const oldLogoKey = existingRows[0]?.logo_key?.trim() || null;

          const patch: Record<string, unknown> = {};
          if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
          if (typeof body.slug === "string" && body.slug.trim()) {
            patch.slug = body.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
          }
          if ("logo_url" in body) {
            patch.logo_url = typeof body.logo_url === "string" && body.logo_url.trim() ? body.logo_url.trim() : null;
          }
          if ("logo_key" in body) {
            patch.logo_key =
              patch.logo_url && typeof body.logo_key === "string" && body.logo_key.trim()
                ? body.logo_key.trim()
                : null;
          }
          if ("description" in body) {
            patch.description =
              typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
          }
          if (Array.isArray(body.supported_pet_types)) {
            patch.supported_pet_types = body.supported_pet_types.filter((t): t is string => typeof t === "string");
          }
          if (Number.isFinite(Number(body.priority_rank))) {
            patch.priority_rank = Math.round(Number(body.priority_rank));
          }
          if (typeof body.is_featured === "boolean") patch.is_featured = body.is_featured;
          if (typeof body.is_active === "boolean") patch.is_active = body.is_active;

          const updated = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?id=eq.${encodeURIComponent(id)}`,
            {
              method: "PATCH",
              headers: { Prefer: "return=representation" },
              body: JSON.stringify(patch),
            },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true, includeProducts: true });
          await purgeEdgeCatalogCache(url.origin);

          const nextLogoKey = "logo_key" in patch ? (patch.logo_key as string | null) : oldLogoKey;
          if (oldLogoKey && oldLogoKey !== nextLogoKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldLogoKey).catch(() => undefined);
          }

          return jsonResponse({ company: updated[0] ?? null });
        }

        if (pathname.startsWith("/api/admin/companies/") && request.method === "DELETE") {
          const admin = await requireAdminUser(request, env);
          const id = decodeURIComponent(pathname.slice("/api/admin/companies/".length)).trim();
          if (!id || id.includes("/")) throw new ApiError(400, "Invalid company id.");

          const existingRows = await adminSupabaseRequest<PublicCompanyRow[]>(
            env,
            admin.accessToken,
            `companies?select=id,logo_key&id=eq.${encodeURIComponent(id)}&limit=1`,
          );
          const oldLogoKey = existingRows[0]?.logo_key?.trim() || null;

          await adminSupabaseRequest<void>(
            env,
            admin.accessToken,
            `companies?id=eq.${encodeURIComponent(id)}`,
            { method: "DELETE" },
          );
          await invalidateCatalogCache(env, { includeCompanies: true, includePersonalized: true, includeProducts: true });
          await purgeEdgeCatalogCache(url.origin);

          if (oldLogoKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldLogoKey).catch(() => undefined);
          }

          return jsonResponse({ deleted: true, id });
        }

        if (pathname === "/api/admin/rankings" && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const body = (await request.json().catch(() => null)) as {
            companies?: Array<{ id: string; priority_rank: number; is_featured?: boolean }>;
            products?: Array<{
              id: string;
              priority_rank?: number;
              company_id?: string | null;
              target_pet_types?: string[];
              target_life_stages?: string[];
              health_tags?: string[];
              feeding_kcal_per_100g?: number | null;
              feeding_notes?: string | null;
            }>;
          } | null;
          if (!body) throw new ApiError(400, "Invalid JSON payload.");

          let updatedCompanies = 0;
          let updatedProducts = 0;

          if (Array.isArray(body.companies)) {
            await Promise.all(
              body.companies.map(async (item) => {
                if (!item.id || !Number.isFinite(Number(item.priority_rank))) return;
                const patch: Record<string, unknown> = { priority_rank: Math.round(Number(item.priority_rank)) };
                if (typeof item.is_featured === "boolean") patch.is_featured = item.is_featured;
                await adminSupabaseRequest(
                  env,
                  admin.accessToken,
                  `companies?id=eq.${encodeURIComponent(item.id)}`,
                  { method: "PATCH", body: JSON.stringify(patch) },
                );
                updatedCompanies += 1;
              }),
            );
          }

          if (Array.isArray(body.products)) {
            await Promise.all(
              body.products.map(async (item) => {
                if (!item.id) return;
                const patch: Record<string, unknown> = {};
                if (Number.isFinite(Number(item.priority_rank))) {
                  patch.priority_rank = Math.round(Number(item.priority_rank));
                }
                if ("company_id" in item) patch.company_id = item.company_id || null;
                if (Array.isArray(item.target_pet_types)) patch.target_pet_types = item.target_pet_types;
                if (Array.isArray(item.target_life_stages)) patch.target_life_stages = item.target_life_stages;
                if (Array.isArray(item.health_tags)) patch.health_tags = item.health_tags;
                if ("feeding_kcal_per_100g" in item) {
                  patch.feeding_kcal_per_100g = item.feeding_kcal_per_100g;
                }
                if ("feeding_notes" in item) patch.feeding_notes = item.feeding_notes;
                if (!Object.keys(patch).length) return;
                await adminSupabaseRequest(
                  env,
                  admin.accessToken,
                  `products?id=eq.${encodeURIComponent(item.id)}`,
                  { method: "PATCH", body: JSON.stringify(patch) },
                );
                updatedProducts += 1;
              }),
            );
          }

          await invalidateCatalogCache(env, {
            includeCompanies: true,
            includeProducts: true,
            includePersonalized: true,
          });
          await purgeEdgeCatalogCache(url.origin);
          return jsonResponse({ updatedCompanies, updatedProducts });
        }

        if (pathname === "/api/admin/pet-profiles" && request.method === "GET") {
          const admin = await requireAdminUser(request, env);
          const rows = await adminSupabaseRequest<
            Array<{
              id: string;
              user_id: string;
              pet_name: string;
              pet_type: string;
              breed: string | null;
              age_months: number | null;
              life_stage: string;
              weight_kg: number | null;
              activity_level: string;
              health_concerns: string[];
              is_active_profile: boolean;
              created_at: string;
              updated_at: string;
            }>
          >(
            env,
            admin.accessToken,
            "pet_profiles?select=id,user_id,pet_name,pet_type,breed,age_months,life_stage,weight_kg,activity_level,health_concerns,is_active_profile,created_at,updated_at&order=updated_at.desc&limit=500",
          );

          const byPetType: Record<string, number> = {};
          const breedCounts: Record<string, number> = {};
          const concernCounts: Record<string, number> = {};
          for (const r of rows) {
            byPetType[r.pet_type] = (byPetType[r.pet_type] ?? 0) + 1;
            const b = r.breed?.trim();
            if (b) breedCounts[b] = (breedCounts[b] ?? 0) + 1;
            for (const c of r.health_concerns ?? []) {
              concernCounts[c] = (concernCounts[c] ?? 0) + 1;
            }
          }
          const topBreeds = Object.entries(breedCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([name, count]) => ({ name, count }));
          const topConcerns = Object.entries(concernCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([name, count]) => ({ name, count }));

          return jsonResponse({
            total: rows.length,
            byPetType,
            topBreeds,
            topConcerns,
            profiles: rows,
          });
        }

        if (pathname.startsWith("/api/admin/pet-spotlights/") && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const slotKey = decodeURIComponent(
            pathname.slice("/api/admin/pet-spotlights/".length),
          ).trim();
          if (!slotKey || slotKey.includes("/")) {
            throw new ApiError(400, "Invalid pet spotlight slot key.");
          }

          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body) {
            throw new ApiError(400, "Invalid JSON payload.");
          }

          const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
            const n = Number(val);
            if (!Number.isFinite(n)) return fallback;
            return Math.min(max, Math.max(min, n));
          };

          const existing = await fetchPetSpotlightForAdmin(env, admin.accessToken, slotKey);
          const oldKey = existing?.food_image_key?.trim() || null;

          const nextFoodUrl =
            typeof body.food_image_url === "string" && body.food_image_url.trim()
              ? body.food_image_url.trim()
              : null;
          const nextFoodKey =
            nextFoodUrl && typeof body.food_image_key === "string" && body.food_image_key.trim()
              ? body.food_image_key.trim()
              : null;

          const patch: Record<string, unknown> = {
            food_image_url: nextFoodUrl,
            food_image_key: nextFoodKey,
            product_id:
              typeof body.product_id === "string" && body.product_id.trim()
                ? body.product_id.trim()
                : null,
            custom_link_url:
              typeof body.custom_link_url === "string" && body.custom_link_url.trim()
                ? body.custom_link_url.trim()
                : null,
            badge_label:
              typeof body.badge_label === "string" && body.badge_label.trim()
                ? body.badge_label.trim()
                : null,
            anchor_x: clamp(body.anchor_x, 0, 100, 50),
            anchor_y: clamp(body.anchor_y, 0, 100, 50),
            food_scale: clamp(body.food_scale, 0.6, 1.4, 1.0),
            food_rotation: clamp(body.food_rotation, -35, 35, 0),
            is_active: typeof body.is_active === "boolean" ? body.is_active : true,
          };

          const updated = await updatePetSpotlightWithAdminToken(
            env,
            admin.accessToken,
            slotKey,
            patch,
          );

          await invalidateCatalogCache(env, { includePetSpotlights: true });
          await purgeEdgeCatalogCache(url.origin);

          if (oldKey && oldKey !== nextFoodKey && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(oldKey).catch(() => undefined);
          }

          return jsonResponse({ spotlight: updated });
        }

        if (pathname === "/api/seo/settings" && request.method === "GET") {
          const result = await getOrSetCache(
            env,
            CACHE_KEYS.seoSettings,
            600,
            () => fetchPublicSeoSettings(env),
            CACHE_KEYS.seoIndex,
          );
          return jsonResponse({ settings: result.value ?? null }, 200, {
            "X-Cache": result.cacheStatus,
            "Cache-Control": "public, max-age=120, s-maxage=600",
          });
        }

        if (pathname === "/api/admin/seo/settings" && request.method === "PUT") {
          const admin = await requireAdminUser(request, env);
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body) throw new ApiError(400, "Invalid JSON payload.");

          const cleanOpt = (key: string): string | null => {
            const val = body[key];
            if (typeof val !== "string") return null;
            const trimmed = val.trim();
            return trimmed ? trimmed : null;
          };

          const patch: Record<string, unknown> = {
            id: 1,
            business_name: cleanOpt("business_name") ?? SITE_NAME,
            street_address: cleanOpt("street_address"),
            area_neighborhood: cleanOpt("area_neighborhood"),
            city: cleanOpt("city") ?? "Tirupati",
            state: cleanOpt("state") ?? "Andhra Pradesh",
            postal_code: cleanOpt("postal_code"),
            phone: cleanOpt("phone"),
            whatsapp: cleanOpt("whatsapp"),
            support_email: cleanOpt("support_email"),
            opening_hours: cleanOpt("opening_hours"),
            google_maps_url: cleanOpt("google_maps_url"),
            google_business_profile_url: cleanOpt("google_business_profile_url"),
            instagram_url: cleanOpt("instagram_url"),
            facebook_url: cleanOpt("facebook_url"),
            justdial_url: cleanOpt("justdial_url"),
            youtube_url: cleanOpt("youtube_url"),
            shipping_summary: cleanOpt("shipping_summary"),
            return_policy_summary: cleanOpt("return_policy_summary"),
            updated_at: new Date().toISOString(),
          };

          const saved = await adminSupabaseRequest<SiteSeoSettings[]>(
            env,
            admin.accessToken,
            "site_seo_settings?on_conflict=id",
            {
              method: "POST",
              headers: {
                Prefer: "resolution=merge-duplicates,return=representation",
              },
              body: JSON.stringify(patch),
            },
          );

          await invalidateCatalogCache(env, { includeProducts: true, includeCategories: true });
          await purgeEdgeCatalogCache(url.origin);
          return jsonResponse({ settings: saved[0] ?? patch });
        }

        if (pathname === "/api/admin/seo/refresh-cache" && request.method === "POST") {
          await requireAdminUser(request, env);
          const invalidated = await invalidateCatalogCache(env, {
            includeProducts: true,
            includeCategories: true,
          });
          await purgeEdgeCatalogCache(url.origin);
          const edgeCache = (caches as unknown as { default?: Cache }).default;
          if (edgeCache) {
            await Promise.all(
              ["/sitemap.xml", "/llms-full.txt"].map((p) =>
                edgeCache.delete(new Request(`${url.origin}${p}`, { method: "GET" })),
              ),
            );
          }
          return jsonResponse({ refreshed: true, invalidated });
        }

        if (pathname === "/api/catalog/invalidate" && request.method === "POST") {
          await requireAdminUser(request, env);
          const body = (await request.json().catch(() => ({}))) as {
            productId?: string;
            includeProducts?: boolean;
            includeCategories?: boolean;
            includeBanners?: boolean;
            includePetSpotlights?: boolean;
            includeCompanies?: boolean;
            includePersonalized?: boolean;
            includeCareHub?: boolean;
          };
          const invalidated = await invalidateCatalogCache(env, body);
          await purgeEdgeCatalogCache(url.origin, body.productId);
          return jsonResponse({ invalidated });
        }

          return jsonResponse({ error: "Not found." }, 404);
        } catch (error) {
          return handleApiError(error);
        }
      }

      if (request.method === "GET" || request.method === "HEAD") {
        // Canonicalize legacy homepage and category URLs
        if (pathname === "/customer/home" || pathname === "/category/all") {
          return Response.redirect(`${SITE_ORIGIN}/`, 301);
        }
        if (pathname === "/category/bird") {
          return Response.redirect(`${SITE_ORIGIN}/category/birds`, 301);
        }
        if (pathname === "/category/small_animal") {
          return Response.redirect(`${SITE_ORIGIN}/pet-shop-tirupati`, 301);
        }

        if (pathname === "/sitemap.xml") {
          if (request.method === "HEAD") {
            return new Response(null, {
              status: 200,
              headers: {
                "Content-Type": "application/xml; charset=utf-8",
                "Cache-Control": "public, max-age=3600, s-maxage=3600",
              },
            });
          }
          return await serveWithEdgeCache(request, ctx, async () => {
            const cached = await getOrSetCache(
              env,
              `${CACHE_KEYS.seoSitemap}:v3`,
              1800,
              () => buildSitemapXml(env),
              CACHE_KEYS.seoIndex,
            );
            return new Response(cached.value, {
              status: 200,
              headers: {
                "Content-Type": "application/xml; charset=utf-8",
                "Cache-Control": "public, max-age=3600, s-maxage=3600",
                "X-Cache": cached.cacheStatus,
              },
            });
          });
        }

        if (pathname === "/robots.txt") {
          const body = buildRobotsTxt();
          return new Response(request.method === "HEAD" ? null : body, {
            status: 200,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "public, max-age=86400, s-maxage=86400",
            },
          });
        }

        if (pathname === "/llms.txt") {
          const body = buildLlmsTxt();
          return new Response(request.method === "HEAD" ? null : body, {
            status: 200,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "public, max-age=86400, s-maxage=86400",
            },
          });
        }

        if (pathname === "/llms-full.txt") {
          if (request.method === "HEAD") {
            return new Response(null, {
              status: 200,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "public, max-age=3600, s-maxage=3600",
              },
            });
          }
          return await serveWithEdgeCache(request, ctx, async () => {
            const cached = await getOrSetCache(
              env,
              `${CACHE_KEYS.seoLlmsFull}:v3`,
              1800,
              () => buildLlmsFullTxt(env),
              CACHE_KEYS.seoIndex,
            );
            return new Response(cached.value, {
              status: 200,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "public, max-age=3600, s-maxage=3600",
                "X-Cache": cached.cacheStatus,
              },
            });
          });
        }

        // Product UUID -> 301 slug redirect & product slug dynamic HTMLRewriter SEO
        if (pathname.startsWith("/product/")) {
          const rawParam = pathname.slice("/product/".length).split("/")[0] ?? "";
          let decodedParam = rawParam;
          try {
            decodedParam = decodeURIComponent(rawParam).trim();
          } catch {
            decodedParam = rawParam.trim();
          }

          if (decodedParam) {
            try {
              if (UUID_REGEX.test(decodedParam)) {
                const lookup = await getOrSetCache(
                  env,
                  CACHE_KEYS.seoProduct(decodedParam),
                  600,
                  () => fetchPublicProductByIdPayload(env, decodedParam),
                  CACHE_KEYS.seoIndex,
                );
                const prod = lookup.value?.product as SeoProductRow | null | undefined;
                const slug = typeof prod?.slug === "string" ? prod.slug.trim() : "";
                if (slug && !UUID_REGEX.test(slug)) {
                  return Response.redirect(`${SITE_ORIGIN}/product/${encodeURIComponent(slug)}`, 301);
                }
              } else {
                const lookup = await getOrSetCache(
                  env,
                  CACHE_KEYS.seoProduct(decodedParam),
                  600,
                  () => fetchPublicProductBySlugPayload(env, decodedParam),
                  CACHE_KEYS.seoIndex,
                );
                const prod = lookup.value?.product as SeoProductRow | null | undefined;
                if (prod) {
                  const assetRes = await env.ASSETS.fetch(new Request(new URL("/", url.origin), { method: "GET" }));
                  if (assetRes.headers.get("Content-Type")?.includes("text/html")) {
                    const meta = buildProductPageSeo(prod, decodedParam);
                    const transformed = injectSeoWithHtmlRewriter(assetRes, meta);
                    return request.method === "HEAD"
                      ? new Response(null, { status: 200, headers: transformed.headers })
                      : transformed;
                  }
                }
              }
            } catch {
              // Fail open to SPA asset if upstream lookup fails
            }
          }
        }

        // Static / category / service Tirupati SEO HTMLRewriter injection
        const hasStaticSeoMatch = getStaticPageSeo(pathname) !== null;
        if (hasStaticSeoMatch) {
          let seoSettings: SiteSeoSettings | null = null;
          try {
            const cachedSeo = await getOrSetCache(
              env,
              CACHE_KEYS.seoSettings,
              600,
              () => fetchPublicSeoSettings(env),
              CACHE_KEYS.seoIndex,
            );
            seoSettings = cachedSeo.value;
          } catch {
            seoSettings = null;
          }
          const staticSeo = getStaticPageSeo(pathname, seoSettings);
          if (staticSeo) {
            const assetRes = await env.ASSETS.fetch(new Request(new URL("/", url.origin), { method: "GET" }));
            if (assetRes.headers.get("Content-Type")?.includes("text/html")) {
              const transformed = injectSeoWithHtmlRewriter(assetRes, staticSeo);
              return request.method === "HEAD"
                ? new Response(null, { status: 200, headers: transformed.headers })
                : transformed;
            }
          }
        }
      }

      return env.ASSETS.fetch(request);
    };

    return withSecurityHeaders(await handleRequest());
  },
} satisfies ExportedHandler<WorkerEnv>;
