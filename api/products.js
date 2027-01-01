import { unstable_cache } from "next/cache";
import { db } from "@/config/firebase";
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
} from "firebase/firestore";
import { serializeFirestoreDoc } from "./serializers";
import {
  normalizeProductName,
  slugifyProductName,
} from "@/config/utils/slugify";
import { calculateTieredPrice } from "@/config/utils/pricing";

const PRODUCTS_COLLECTION = "products";
const FIVE_DAYS_SECONDS = 5 * 24 * 60 * 60; // 432,000 seconds
const PAGE_SIZE = 500;

/**
 * Sort product size variations consistently from smallest to largest.
 */
export function sortVariationsBySize(variations) {
  const parseSize = (s) => {
    if (!s) return 0;
    const cleanS = s.toString().toLowerCase();

    const dimMatch = cleanS.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);
    if (dimMatch) {
      return parseFloat(dimMatch[1]) * parseFloat(dimMatch[2]);
    }

    const singleMatch = cleanS.match(/(\d+(?:\.\d+)?)/);
    if (singleMatch) {
      return parseFloat(singleMatch[1]);
    }

    return 0;
  };

  return [...variations].sort((a, b) => parseSize(a.size) - parseSize(b.size));
}

function getVariationPriceBounds(product) {
  const possibleQuantities =
    product.useTieredPricing &&
    product.tieredPrices &&
    Object.keys(product.tieredPrices).length > 0
      ? Object.keys(product.tieredPrices).map(Number)
      : [50, 100, 500, 1000];

  const itemPrices = possibleQuantities.map((qty) =>
    calculateTieredPrice(
      qty,
      product.price,
      product.useTieredPricing,
      product.tieredPrices,
    ),
  );

  return {
    itemMin: Math.min(...itemPrices),
    itemMax: Math.max(...itemPrices),
  };
}

/**
 * Fetch all products from Firestore using cursor pagination (cached for 5 days).
 * Avoids fixed page-size caps while requiring no composite Firestore indexes.
 */
export const getProducts = unstable_cache(
  async () => {
    const productsRef = collection(db, PRODUCTS_COLLECTION);
    const allDocs = [];
    let lastDoc = null;

    while (true) {
      const q = lastDoc
        ? query(
            productsRef,
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(PAGE_SIZE),
          )
        : query(productsRef, orderBy(documentId()), limit(PAGE_SIZE));

      const snapshot = await getDocs(q);
      if (snapshot.empty) break;

      for (const docSnap of snapshot.docs) {
        allDocs.push(serializeFirestoreDoc(docSnap));
      }

      if (snapshot.docs.length < PAGE_SIZE) break;
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
    }

    return allDocs;
  },
  ["products-all"],
  {
    revalidate: FIVE_DAYS_SECONDS,
    tags: ["products"],
  },
);

/**
 * Group all Firestore products into deduplicated collections keyed by clean slug.
 * Merges accidental whitespace typos (e.g., double spaces or trailing spaces).
 */
export async function getAllProductCollections() {
  const products = await getProducts();
  const grouped = new Map();

  for (const product of products) {
    const displayName = normalizeProductName(product.name);
    const slug = slugifyProductName(displayName);
    if (!slug) continue;

    const { itemMin, itemMax } = getVariationPriceBounds(product);
    const normalizedProduct = {
      ...product,
      name: displayName,
      slug,
      itemMin,
      itemMax,
    };

    if (!grouped.has(slug)) {
      grouped.set(slug, {
        ...normalizedProduct,
        slug,
        displayName,
        variations: [normalizedProduct],
        minPrice: itemMin,
        maxPrice: itemMax,
        lastModified: product.updatedAt || product.createdAt || null,
      });
    } else {
      const entry = grouped.get(slug);
      entry.variations.push(normalizedProduct);
      entry.minPrice = Math.min(entry.minPrice, itemMin);
      entry.maxPrice = Math.max(entry.maxPrice, itemMax);

      // Prefer variation metadata that provides a general image/description
      if (!entry.genImage && product.genImage) {
        entry.genImage = product.genImage;
      }
      if (!entry.genDescription && product.genDescription) {
        entry.genDescription = product.genDescription;
      }

      const candidateDate = product.updatedAt || product.createdAt;
      if (
        candidateDate &&
        (!entry.lastModified || new Date(candidateDate) > new Date(entry.lastModified))
      ) {
        entry.lastModified = candidateDate;
      }
    }
  }

  return Array.from(grouped.values()).map((col) => ({
    ...col,
    variations: sortVariationsBySize(col.variations),
  }));
}

/**
 * Fetch all size/price variations matching a product slug or raw name (cached for 5 days).
 * Matches by normalized hyphenated slug so trailing/double spaces always resolve cleanly.
 */
export function getProductVariations(slugOrName) {
  const targetSlug = slugifyProductName(slugOrName || "");

  return unstable_cache(
    async () => {
      if (!targetSlug) return [];
      const allProducts = await getProducts();
      const matched = allProducts
        .filter(
          (p) =>
            typeof p.name === "string" &&
            slugifyProductName(p.name) === targetSlug,
        )
        .map((p) => ({
          ...p,
          name: normalizeProductName(p.name),
          slug: targetSlug,
        }));
      return sortVariationsBySize(matched);
    },
    ["product-variations-slug", targetSlug],
    {
      revalidate: FIVE_DAYS_SECONDS,
      tags: ["products", `product-slug-${targetSlug}`],
    },
  )();
}

/**
 * Fetch related product collections for hub-and-spoke internal linking.
 * Prioritizes collections in the same category, then fills from other categories.
 */
export async function getRelatedCollections(
  category,
  excludeSlug,
  maxCount = 4,
) {
  const collections = await getAllProductCollections();
  const others = collections.filter((c) => c.slug !== excludeSlug);

  const sameCategory = category
    ? others.filter((c) => c.category === category)
    : [];
  const differentCategory = category
    ? others.filter((c) => c.category !== category)
    : others;

  return [...sameCategory, ...differentCategory].slice(0, maxCount);
}

/**
 * Fetch a single product variation by its Firestore document ID (cached for 5 days).
 * Returns null if the document does not exist.
 */
export function getProductById(productId) {
  return unstable_cache(
    async () => {
      const docRef = doc(db, PRODUCTS_COLLECTION, productId);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        return null;
      }

      const serialized = serializeFirestoreDoc(docSnap);
      const displayName = normalizeProductName(serialized.name);
      return {
        ...serialized,
        name: displayName || serialized.name,
        slug: slugifyProductName(displayName || serialized.name),
      };
    },
    ["product-by-id", productId],
    {
      revalidate: FIVE_DAYS_SECONDS,
      tags: ["products", `product-${productId}`],
    },
  )();
}
