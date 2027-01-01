import {
  getAllProductCollections,
  getProductById,
  getProductVariations,
} from "@/api/products";
import { COMPANY_INFO } from "@/config/data/companyInfo";
import { calculateTieredPrice } from "@/config/utils/pricing";
import {
  convertPrice,
  currencies as SUPPORTED_CURRENCIES,
  formatPrice,
} from "@/config/utils/currencyUtils";
import {
  getProductCollectionPath,
  getProductVariationPath,
  slugifyProductName,
} from "@/config/utils/slugify";

const SUPPORTED_CURRENCY_CODES = new Set(
  SUPPORTED_CURRENCIES.map((c) => c.code),
);
const DEFAULT_TIERS = [50, 100, 500, 1000];
const EXCHANGE_RATE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

let cachedRatesEntry = null;

/**
 * Normalize any user/client currency code to one of the 5 supported storefront currencies.
 */
export function normalizeCurrency(rawCurrency) {
  if (typeof rawCurrency !== "string") return "PKR";
  const upper = rawCurrency.trim().toUpperCase();
  return SUPPORTED_CURRENCY_CODES.has(upper) ? upper : "PKR";
}

/**
 * Fetch live PKR-based exchange rates server-side with a 12-hour cache.
 * Gracefully falls back to PKR-only rates if the API key is missing or the upstream API fails.
 */
export async function getServerExchangeRates() {
  const now = Date.now();
  if (cachedRatesEntry && now - cachedRatesEntry.fetchedAt < EXCHANGE_RATE_TTL_MS) {
    return { rates: cachedRatesEntry.rates, isFallback: false };
  }

  const apiKey =
    process.env.CURRENCY_API_KEY || process.env.NEXT_PUBLIC_CURRENCY_API_KEY;

  if (!apiKey) {
    return { rates: { PKR: 1 }, isFallback: true };
  }

  try {
    const response = await fetch(
      `https://v6.exchangerate-api.com/v6/${apiKey}/latest/PKR`,
      { next: { revalidate: 43200 } },
    );

    if (!response.ok) {
      throw new Error(`ExchangeRate API HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data.result !== "success" || !data.conversion_rates) {
      throw new Error(data["error-type"] || "Invalid exchange rate response");
    }

    const rates = { PKR: 1, ...data.conversion_rates };
    cachedRatesEntry = { rates, fetchedAt: now };
    return { rates, isFallback: false };
  } catch (err) {
    console.error("Failed to fetch server exchange rates for AI quote:", err);
    return { rates: { PKR: 1 }, isFallback: true };
  }
}

/**
 * Extract sorted numeric tier quantities for a product variation.
 */
export function getAvailableTierQuantities(product) {
  if (
    product?.useTieredPricing &&
    product?.tieredPrices &&
    typeof product.tieredPrices === "object"
  ) {
    const keys = Object.keys(product.tieredPrices)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);

    if (keys.length > 0) return keys;
  }

  return [...DEFAULT_TIERS];
}

/**
 * Resolve which pricing tier applies for a requested quantity.
 * Snaps down to the highest tier <= quantity; flags belowMoq if quantity < smallest tier.
 */
export function resolveApplicableTier(requestedQty, availableTiers) {
  const sorted = [...availableTiers].sort((a, b) => a - b);
  const minTier = sorted[0] || 50;
  const qty = Math.floor(Number(requestedQty) || 0);

  if (qty < minTier) {
    return {
      appliedTier: minTier,
      minimumOrderQty: minTier,
      belowMoq: true,
    };
  }

  let appliedTier = minTier;
  for (const tier of sorted) {
    if (qty >= tier) {
      appliedTier = tier;
    } else {
      break;
    }
  }

  return {
    appliedTier,
    minimumOrderQty: minTier,
    belowMoq: false,
  };
}

/**
 * Build a full PKR tier breakdown table for a product variation using the canonical pricing formula.
 */
export function buildVariationTierPricesPKR(product) {
  const tiers = getAvailableTierQuantities(product);
  const breakdown = {};

  for (const qty of tiers) {
    const unitPKR = calculateTieredPrice(
      qty,
      product.price,
      product.useTieredPricing,
      product.tieredPrices,
    );
    breakdown[qty] = Number(unitPKR.toFixed(2));
  }

  return breakdown;
}

/**
 * Convert a product's materialStructure (string or layer-micron map) into a concise summary string.
 */
export function summarizeMaterialStructure(materialStructure) {
  if (!materialStructure) return null;
  if (typeof materialStructure === "string") {
    return materialStructure.trim().slice(0, 120) || null;
  }
  if (typeof materialStructure === "object") {
    const entries = Object.entries(materialStructure)
      .filter(([, val]) => val !== null && val !== undefined && val !== "")
      .map(([layer, microns]) => `${layer} (${microns}µm)`);
    return entries.length > 0 ? entries.join(" / ") : null;
  }
  return null;
}

function truncateText(text, maxLength = 140) {
  if (typeof text !== "string") return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Transform a grouped collection from getAllProductCollections() into a compact CAG index entry.
 */
export function buildCompactCollection(col) {
  const variations = Array.isArray(col.variations) ? col.variations : [];
  const inStockCount = variations.filter((v) => v.inStock !== false).length;

  return {
    slug: col.slug,
    name: col.displayName || col.name,
    category: col.category || "Flexible Packaging",
    url: getProductCollectionPath(col.slug),
    minPricePKR: Number.isFinite(col.minPrice) ? Number(col.minPrice.toFixed(2)) : null,
    maxPricePKR: Number.isFinite(col.maxPrice) ? Number(col.maxPrice.toFixed(2)) : null,
    totalSizes: variations.length,
    inStockCount,
    materialSummary: summarizeMaterialStructure(col.materialStructure),
    shortDescription: truncateText(col.genDescription || col.description, 140),
    sizes: variations.map((v) => ({
      id: v.id,
      size: v.size ? String(v.size).trim() : "Standard",
      inStock: v.inStock !== false,
    })),
  };
}

/**
 * Load the compact product index for all collections (backed by 5-day unstable_cache).
 */
export async function getCompactCatalogIndex() {
  const collections = await getAllProductCollections();
  return collections.map(buildCompactCollection);
}

/**
 * Format the compact product index into a token-efficient Markdown catalog block for CAG.
 * Keeps every collection, category, size list, and canonical /shop/<slug> URL visible to the LLM
 * so multilingual queries match accurately without a Vector DB.
 */
export function formatCatalogIndexForPrompt(compactCollections) {
  if (!Array.isArray(compactCollections) || compactCollections.length === 0) {
    return "## Product Catalog\n(No products currently loaded — call searchProducts or direct the customer to /shop.)";
  }

  const lines = [
    `## Product Catalog Index (${compactCollections.length} Collections)`,
    `Use exact slugs/IDs below when calling getProductDetails or calculateQuote. Never invent product URLs or prices.`,
    ``,
  ];

  for (const col of compactCollections) {
    const priceLabel =
      col.minPricePKR !== null && col.maxPricePKR !== null
        ? col.minPricePKR === col.maxPricePKR
          ? `PKR ${col.minPricePKR}/pc`
          : `PKR ${col.minPricePKR}–${col.maxPricePKR}/pc`
        : "Quote on request";

    const sizeLabels = col.sizes
      .map((s) => `${s.size}${s.inStock ? "" : " [OOS]"}`)
      .join(", ");

    const parts = [
      `- **${col.name}** | slug: \`${col.slug}\` | url: ${col.url}`,
      `  category: ${col.category} | range: ${priceLabel} | in-stock sizes: ${col.inStockCount}/${col.totalSizes}`,
    ];

    if (sizeLabels) {
      parts.push(`  sizes (CM): ${sizeLabels}`);
    }
    if (col.materialSummary) {
      parts.push(`  material: ${col.materialSummary}`);
    }

    lines.push(parts.join("\n"));
  }

  return lines.join("\n");
}

/**
 * Deterministic keyword & filter search over the cached product catalog.
 * Designed for tool calls when the model passes normalized English keywords, category, or size.
 */
export async function searchCatalog({
  query = "",
  category = "",
  inStockOnly = false,
  limit = 6,
} = {}) {
  const index = await getCompactCatalogIndex();
  const maxResults = Math.min(Math.max(Number(limit) || 6, 1), 15);

  const tokens = String(query || "")
    .toLowerCase()
    .replace(/[^a-z0-9x.\s-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const catFilter = String(category || "").trim().toLowerCase();

  const scored = index
    .filter((col) => {
      if (inStockOnly && col.inStockCount === 0) return false;
      if (catFilter && !col.category.toLowerCase().includes(catFilter)) {
        return false;
      }
      return true;
    })
    .map((col) => {
      if (tokens.length === 0) {
        return { col, score: 1 };
      }

      const nameLower = col.name.toLowerCase();
      const catLower = col.category.toLowerCase();
      const slugLower = col.slug.toLowerCase();
      const matLower = (col.materialSummary || "").toLowerCase();
      const descLower = (col.shortDescription || "").toLowerCase();
      const sizesLower = col.sizes.map((s) => s.size.toLowerCase()).join(" ");

      let score = 0;
      for (const token of tokens) {
        if (nameLower.includes(token)) score += 5;
        if (slugLower.includes(token)) score += 3;
        if (catLower.includes(token)) score += 4;
        if (sizesLower.includes(token)) score += 4;
        if (matLower.includes(token)) score += 2;
        if (descLower.includes(token)) score += 1;
      }

      return { col, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((entry) => entry.col);

  return {
    totalMatches: scored.length,
    results: scored,
  };
}

/**
 * Fetch detailed specifications, stock status, URLs, and PKR tier tables
 * for either a single variation (productId) or an entire product collection (slug/name).
 */
export async function getProductDetailsForAI({ productId, slug } = {}) {
  if (productId && typeof productId === "string" && productId.trim()) {
    const product = await getProductById(productId.trim());
    if (!product) {
      return { found: false, error: `No product variation found for ID "${productId}".` };
    }

    const tiersPKR = buildVariationTierPricesPKR(product);
    return {
      found: true,
      type: "variation",
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        url: getProductVariationPath(product.slug, product.id),
        collectionUrl: getProductCollectionPath(product.slug),
        category: product.category || "Flexible Packaging",
        size: product.size ? `${product.size} CM` : "Standard",
        inStock: product.inStock !== false,
        description: product.genDescription || product.description || null,
        materialStructure: product.materialStructure || null,
        capacitySpecs: product.capacitySpecs || null,
        technicalSpecs: product.technicalSpecs || null,
        printingPricePerColorPerSidePKR: Number(product.printingPrice) || 0,
        tieredUnitPricesPKR: tiersPKR,
      },
    };
  }

  if (slug && typeof slug === "string" && slug.trim()) {
    const normalizedSlug = slugifyProductName(slug);
    const variations = await getProductVariations(normalizedSlug);

    if (!variations || variations.length === 0) {
      return { found: false, error: `No product collection found for "${slug}".` };
    }

    const primary = variations[0];
    return {
      found: true,
      type: "collection",
      collection: {
        name: primary.name,
        slug: primary.slug,
        url: getProductCollectionPath(primary.slug),
        category: primary.category || "Flexible Packaging",
        description: primary.genDescription || primary.description || null,
        materialStructure: primary.materialStructure || null,
        printingPricePerColorPerSidePKR: Number(primary.printingPrice) || 0,
        variationCount: variations.length,
        variations: variations.map((v) => ({
          id: v.id,
          size: v.size ? `${v.size} CM` : "Standard",
          inStock: v.inStock !== false,
          url: getProductVariationPath(v.slug, v.id),
          capacitySpecs: v.capacitySpecs || null,
          tieredUnitPricesPKR: buildVariationTierPricesPKR(v),
        })),
      },
    };
  }

  return {
    found: false,
    error: "Provide either a productId or a product slug to look up details.",
  };
}

/**
 * Pure deterministic quote calculator for a resolved product variation.
 * Reuses calculateTieredPrice(), convertPrice(), and formatPrice() directly.
 */
export function calculateVariationQuote({
  product,
  quantity,
  currency = "PKR",
  rates = { PKR: 1 },
  isFallbackRates = false,
  includeShipping = false,
}) {
  const requestedCurrency = normalizeCurrency(currency);
  const canConvert =
    requestedCurrency === "PKR" ||
    (!isFallbackRates && Boolean(rates && rates[requestedCurrency]));
  const effectiveCurrency = canConvert ? requestedCurrency : "PKR";

  const availableTiers = getAvailableTierQuantities(product);
  const { appliedTier, minimumOrderQty, belowMoq } = resolveApplicableTier(
    quantity,
    availableTiers,
  );

  const effectiveQuantity = belowMoq
    ? minimumOrderQty
    : Math.floor(Number(quantity) || minimumOrderQty);

  const unitPricePKR = Number(
    calculateTieredPrice(
      appliedTier,
      product.price,
      product.useTieredPricing,
      product.tieredPrices,
    ).toFixed(2),
  );

  const subtotalPKR = Number((unitPricePKR * effectiveQuantity).toFixed(2));
  const shippingFeePKR = includeShipping
    ? COMPANY_INFO.orderingAndPricing.checkoutPayment.standardCheckoutShippingFeePKR
    : 0;
  const grandTotalPKR = Number((subtotalPKR + shippingFeePKR).toFixed(2));

  const unitPriceConverted = convertPrice(unitPricePKR, effectiveCurrency, rates);
  const subtotalConverted = convertPrice(subtotalPKR, effectiveCurrency, rates);
  const shippingFeeConverted = includeShipping
    ? convertPrice(shippingFeePKR, effectiveCurrency, rates)
    : 0;
  const grandTotalConverted = Number(
    (subtotalConverted + shippingFeeConverted).toFixed(2),
  );

  return {
    found: true,
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      size: product.size ? `${product.size} CM` : "Standard",
      inStock: product.inStock !== false,
      url: getProductVariationPath(product.slug, product.id),
    },
    requestedQuantity: Number(quantity) || 0,
    effectiveQuantity,
    appliedTier,
    availableTiers,
    minimumOrderQty,
    belowMoq,
    currency: effectiveCurrency,
    currencyFallbackNotice:
      !canConvert && requestedCurrency !== "PKR"
        ? `Live ${requestedCurrency} exchange rates are temporarily unavailable; showing exact base PKR pricing instead.`
        : null,
    pricing: {
      unitPricePKR,
      subtotalPKR,
      shippingFeePKR: includeShipping ? shippingFeePKR : null,
      grandTotalPKR,
      unitPriceFormatted: formatPrice(unitPriceConverted, effectiveCurrency),
      subtotalFormatted: formatPrice(subtotalConverted, effectiveCurrency),
      shippingFeeFormatted: includeShipping
        ? formatPrice(shippingFeeConverted, effectiveCurrency)
        : null,
      grandTotalFormatted: formatPrice(grandTotalConverted, effectiveCurrency),
      standardCheckoutShippingNote: `Standard online checkout shipping fee is ${formatPrice(
        convertPrice(
          COMPANY_INFO.orderingAndPricing.checkoutPayment.standardCheckoutShippingFeePKR,
          effectiveCurrency,
          rates,
        ),
        effectiveCurrency,
      )} (PKR ${COMPANY_INFO.orderingAndPricing.checkoutPayment.standardCheckoutShippingFeePKR}).`,
    },
    customPrintingNote:
      Number(product.printingPrice) > 0
        ? `Custom screen/logo printing starts at 1,000 PCS MOQ (No cylinder charges on stock sizes; approx. PKR ${product.printingPrice} per color per side).`
        : "Custom logo printing starts at 1,000 PCS MOQ (500 PCS for Single Pass Digital). Request a custom quote at /contact.",
  };
}

export const CAPACITY_GUIDE_KEYS = [
  "Flour",
  "Ispaghol",
  "Mix Dry Fruits",
  "Moringa Powder",
  "Tea",
  "Mix Spices",
  "Dehydrated Fruits",
  "Pink Salt",
  "Mix Seeds",
  "Rice & Pulses",
  "Mix Nimco",
];

const CAPACITY_KEY_ALIASES = [
  { key: "Pink Salt", terms: ["pink salt", "salt", "namak", "sugar", "cheeni", "crystal"] },
  { key: "Tea", terms: ["tea", "chai", "patti", "green tea", "coffee", "kahwa"] },
  { key: "Mix Spices", terms: ["spice", "spices", "masala", "mirch", "haldi", "turmeric", "chili", "seasoning", "herb"] },
  { key: "Rice & Pulses", terms: ["rice", "chawal", "pulse", "pulses", "daal", "dal", "lentil", "bean", "chana", "grain", "lobia"] },
  { key: "Mix Dry Fruits", terms: ["dry fruit", "dry fruits", "nut", "nuts", "almond", "badam", "cashew", "kaju", "walnut", "akhrot", "pistachio", "pista", "raisin", "kishmish", "date", "khajoor"] },
  { key: "Dehydrated Fruits", terms: ["dehydrated", "dried fruit", "fruit chip", "mango slice"] },
  { key: "Mix Seeds", terms: ["seed", "seeds", "chia", "flax", "sunflower", "pumpkin", "sesame", "til", "kalonji", "tukhm"] },
  { key: "Mix Nimco", terms: ["nimco", "nimko", "snack", "snacks", "namkeen", "chips", "granola", "popcorn", "trail mix", "biscuit", "cookie"] },
  { key: "Flour", terms: ["flour", "atta", "aata", "maida", "besan", "suji", "semolina", "oats"] },
  { key: "Moringa Powder", terms: ["moringa", "powder", "protein", "supplement", "matcha", "cocoa", "whey", "milk powder"] },
  { key: "Ispaghol", terms: ["ispaghol", "isabgol", "psyllium", "husk", "bhusi"] },
];

/**
 * Parse a capacity string such as "250g", "1000g", or "1.5kg" into numeric grams.
 */
export function parseCapacityGrams(rawValue) {
  if (typeof rawValue === "number" && Number.isFinite(rawValue) && rawValue > 0) {
    return rawValue;
  }
  if (typeof rawValue !== "string") return null;

  const clean = rawValue.trim().toLowerCase();
  const kgMatch = clean.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch) return Math.round(parseFloat(kgMatch[1]) * 1000);

  const gMatch = clean.match(/(\d+(?:\.\d+)?)\s*g/);
  if (gMatch) return Math.round(parseFloat(gMatch[1]));

  const plainNum = clean.match(/^(\d+(?:\.\d+)?)$/);
  if (plainNum) return Math.round(parseFloat(plainNum[1]));

  return null;
}

/**
 * Map a user or tool item description (English or Roman Urdu) to one of the 11 canonical
 * Firestore capacitySpecs keys.
 */
export function resolveCapacityKey(rawItemType) {
  if (typeof rawItemType !== "string" || !rawItemType.trim()) return null;
  const lower = rawItemType.trim().toLowerCase();

  // 1. Exact case-insensitive match on canonical key
  const exact = CAPACITY_GUIDE_KEYS.find((k) => k.toLowerCase() === lower);
  if (exact) return exact;

  // 2. Substring match against canonical keys
  const partial = CAPACITY_GUIDE_KEYS.find(
    (k) => lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower),
  );
  if (partial) return partial;

  // 3. Synonym / Roman Urdu alias match
  for (const entry of CAPACITY_KEY_ALIASES) {
    if (entry.terms.some((term) => lower.includes(term))) {
      return entry.key;
    }
  }

  return null;
}

/**
 * Deterministically recommend pouch sizes across the live catalog using Firestore capacitySpecs.
 * Prefers in-stock variations whose rated capacity for the matched item is >= targetGrams
 * (tightest comfortable fit first). Flags if targetGrams exceeds all standard catalog capacities.
 */
export async function recommendSizesByCapacity({
  itemType,
  targetGrams,
  category = "",
  slug = "",
  inStockOnly = false,
  limit = 6,
} = {}) {
  const grams = Math.round(Number(targetGrams) || 0);
  if (grams <= 0) {
    return {
      found: false,
      error: "Provide a valid positive target weight in grams (e.g. 250 for 250g, 1000 for 1kg).",
    };
  }

  const resolvedKey = resolveCapacityKey(itemType);
  if (!resolvedKey) {
    return {
      found: false,
      supportedItemTypes: CAPACITY_GUIDE_KEYS,
      error: `Could not map "${itemType}" to a standard capacity guide category. Choose the closest density match from supportedItemTypes.`,
    };
  }

  const collections = await getAllProductCollections();
  const catFilter = String(category || "").trim().toLowerCase();
  const slugFilter = slug ? slugifyProductName(slug) : "";
  const maxResults = Math.min(Math.max(Number(limit) || 6, 1), 12);

  const candidates = [];

  for (const col of collections) {
    if (slugFilter && col.slug !== slugFilter) continue;
    if (catFilter && !(col.category || "").toLowerCase().includes(catFilter)) continue;

    for (const v of col.variations || []) {
      const isInStock = v.inStock !== false;
      if (inStockOnly && !isInStock) continue;
      if (!v.capacitySpecs || typeof v.capacitySpecs !== "object") continue;

      const rawCap = v.capacitySpecs[resolvedKey];
      const capGrams = parseCapacityGrams(rawCap);
      if (!capGrams) continue;

      const tiersPKR = buildVariationTierPricesPKR(v);
      const tierVals = Object.values(tiersPKR).filter((n) => Number.isFinite(n) && n > 0);
      const minUnitPKR = tierVals.length ? Math.min(...tierVals) : null;
      const maxUnitPKR = tierVals.length ? Math.max(...tierVals) : null;

      candidates.push({
        productId: v.id,
        name: col.displayName || v.name,
        slug: col.slug,
        category: col.category || "Flexible Packaging",
        size: v.size ? `${String(v.size).trim()} CM` : "Standard",
        inStock: isInStock,
        url: getProductVariationPath(col.slug, v.id),
        collectionUrl: getProductCollectionPath(col.slug),
        matchedItemKey: resolvedKey,
        capacityLabel: String(rawCap).trim(),
        capacityGrams: capGrams,
        unitPriceRangePKR:
          minUnitPKR !== null && maxUnitPKR !== null
            ? minUnitPKR === maxUnitPKR
              ? `PKR ${minUnitPKR}/pc`
              : `PKR ${minUnitPKR}–${maxUnitPKR}/pc`
            : "Quote on request",
      });
    }
  }

  if (candidates.length === 0) {
    return {
      found: false,
      matchedItemKey: resolvedKey,
      targetGrams: grams,
      error: "No products with size-guide capacity data matched those filters. Try widening the category or contact us at /contact.",
    };
  }

  // Prefer sizes >= targetGrams (tightest fit first), with small 5% tolerance labeled as tight fit
  const fitting = candidates
    .filter((c) => c.capacityGrams >= Math.floor(grams * 0.95))
    .sort((a, b) => {
      // Strongly prefer true fits (>= targetGrams) over 95% tight fits
      const aTrueFit = a.capacityGrams >= grams ? 0 : 1;
      const bTrueFit = b.capacityGrams >= grams ? 0 : 1;
      if (aTrueFit !== bTrueFit) return aTrueFit - bTrueFit;

      // Prefer tightest headroom above targetGrams
      const aDiff = Math.abs(a.capacityGrams - grams);
      const bDiff = Math.abs(b.capacityGrams - grams);
      if (aDiff !== bDiff) return aDiff - bDiff;

      // Prefer in-stock variations
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .map((c) => ({
      ...c,
      fitNote:
        c.capacityGrams === grams
          ? "exact fit"
          : c.capacityGrams < grams
            ? "very tight fit (slightly under target)"
            : c.capacityGrams <= grams * 1.35
              ? "ideal comfortable fit"
              : "roomy fit (extra headspace)",
    }));

  if (fitting.length > 0) {
    // Unless user filtered to a single collection, show at most 1 best size per collection first so options are diverse
    const selected = [];
    const seenSlugs = new Set();

    if (!slugFilter) {
      for (const item of fitting) {
        if (selected.length >= maxResults) break;
        if (!seenSlugs.has(item.slug)) {
          seenSlugs.add(item.slug);
          selected.push(item);
        }
      }
    }

    for (const item of fitting) {
      if (selected.length >= maxResults) break;
      if (!selected.includes(item)) {
        selected.push(item);
      }
    }

    return {
      found: true,
      matchedItemKey: resolvedKey,
      requestedItemType: itemType,
      targetGrams: grams,
      exceedsMaxCatalogCapacity: false,
      totalFittingVariations: fitting.length,
      recommendations: selected,
    };
  }

  // Target weight exceeds every standard pouch capacity in catalog — return largest options transparently
  const largest = [...candidates]
    .sort((a, b) => {
      if (b.capacityGrams !== a.capacityGrams) return b.capacityGrams - a.capacityGrams;
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .slice(0, Math.min(maxResults, 4))
    .map((c) => ({
      ...c,
      fitNote: `largest standard size available (holds up to ${c.capacityLabel})`,
    }));

  return {
    found: true,
    matchedItemKey: resolvedKey,
    requestedItemType: itemType,
    targetGrams: grams,
    exceedsMaxCatalogCapacity: true,
    maxCatalogCapacityGrams: largest[0]?.capacityGrams || null,
    note: `Requested ${grams}g exceeds our largest standard in-stock size guide capacity (${largest[0]?.capacityLabel || "N/A"}) for ${resolvedKey}. Suggest splitting into smaller packs or contacting sales at /contact for custom large-size manufacturing.`,
    recommendations: largest,
  };
}

/**
 * End-to-end deterministic quote tool helper backed by Firestore + live server exchange rates.
 */
export async function calculateQuoteForAI({
  productId,
  slug,
  size,
  quantity,
  currency = "PKR",
  includeShipping = false,
} = {}) {
  let targetProduct = null;

  if (productId && typeof productId === "string" && productId.trim()) {
    targetProduct = await getProductById(productId.trim());
  } else if (slug && typeof slug === "string" && slug.trim()) {
    const variations = await getProductVariations(slug);
    if (variations.length === 1) {
      targetProduct = variations[0];
    } else if (variations.length > 1 && size) {
      const cleanSize = String(size).toLowerCase().replace(/\s*cm\s*/g, "").trim();
      targetProduct =
        variations.find((v) =>
          String(v.size || "").toLowerCase().replace(/\s*cm\s*/g, "").trim() === cleanSize,
        ) ||
        variations.find((v) =>
          String(v.size || "").toLowerCase().includes(cleanSize),
        ) ||
        null;
    } else if (variations.length > 1) {
      return {
        found: false,
        needsSizeSelection: true,
        message: `Multiple sizes exist for "${variations[0].name}". Ask the customer which size they want, or specify a productId.`,
        availableSizes: variations.map((v) => ({
          id: v.id,
          size: v.size ? `${v.size} CM` : "Standard",
          inStock: v.inStock !== false,
          url: getProductVariationPath(v.slug, v.id),
        })),
      };
    }
  }

  if (!targetProduct) {
    return {
      found: false,
      error: "Could not find a matching product variation. Verify the productId, slug, or size first.",
    };
  }

  const { rates, isFallback } = await getServerExchangeRates();

  return calculateVariationQuote({
    product: targetProduct,
    quantity,
    currency,
    rates,
    isFallbackRates: isFallback,
    includeShipping: Boolean(includeShipping),
  });
}
