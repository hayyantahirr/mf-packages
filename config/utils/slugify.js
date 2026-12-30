/**
 * Collapse leading, trailing, and repeated internal whitespace into single spaces.
 */
export function normalizeProductName(name) {
  if (typeof name !== "string") return "";
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Convert a product name into a clean, lowercase, hyphenated URL slug.
 * Example: "Front Transparent & Back Pure Gold Aluminium Pouch"
 *       -> "front-transparent-and-back-pure-gold-aluminium-pouch"
 */
export function slugifyProductName(name) {
  const normalized = normalizeProductName(name);
  if (!normalized) return "";

  return normalized
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Build the canonical storefront path for a product collection or variation.
 */
export function getProductCollectionPath(nameOrSlug) {
  const slug = slugifyProductName(nameOrSlug);
  return slug ? `/shop/${slug}` : "/shop";
}

export function getProductVariationPath(nameOrSlug, productId) {
  const slug = slugifyProductName(nameOrSlug);
  if (!slug) return "/shop";
  if (!productId) return `/shop/${slug}`;
  return `/shop/${slug}/${encodeURIComponent(String(productId).trim())}`;
}
