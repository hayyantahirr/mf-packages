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

const PRODUCTS_COLLECTION = "products";
const FIVE_DAYS_SECONDS = 5 * 24 * 60 * 60; // 432,000 seconds
const PAGE_SIZE = 500;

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
 * Fetch all size/price variations sharing the same trimmed product name (cached for 5 days).
 * Trims whitespace so Firestore names with accidental trailing spaces still resolve cleanly.
 */
export function getProductVariations(productName) {
  const normalizedTarget = (productName || "").trim();

  return unstable_cache(
    async () => {
      if (!normalizedTarget) return [];
      const allProducts = await getProducts();
      return allProducts.filter(
        (p) => typeof p.name === "string" && p.name.trim() === normalizedTarget,
      );
    },
    ["product-variations", normalizedTarget],
    {
      revalidate: FIVE_DAYS_SECONDS,
      tags: ["products", `product-name-${normalizedTarget}`],
    },
  )();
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

      return serializeFirestoreDoc(docSnap);
    },
    ["product-by-id", productId],
    {
      revalidate: FIVE_DAYS_SECONDS,
      tags: ["products", `product-${productId}`],
    },
  )();
}
