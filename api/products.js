import { unstable_cache } from "next/cache";
import { db } from "@/config/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { serializeFirestoreDoc } from "./serializers";

const PRODUCTS_COLLECTION = "products";
const FIVE_DAYS_SECONDS = 5 * 24 * 60 * 60; // 432,000 seconds

/**
 * Fetch all products from Firestore (cached for 5 days).
 */
export const getProducts = unstable_cache(
  async () => {
    const querySnapshot = await getDocs(collection(db, PRODUCTS_COLLECTION));
    return querySnapshot.docs.map(serializeFirestoreDoc);
  },
  ["products-all"],
  {
    revalidate: FIVE_DAYS_SECONDS,
    tags: ["products"],
  },
);

/**
 * Fetch all size/price variations sharing the same product name (cached for 5 days).
 */
export function getProductVariations(productName) {
  return unstable_cache(
    async () => {
      const q = query(
        collection(db, PRODUCTS_COLLECTION),
        where("name", "==", productName),
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(serializeFirestoreDoc);
    },
    ["product-variations", productName],
    {
      revalidate: FIVE_DAYS_SECONDS,
      tags: ["products", `product-name-${productName}`],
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
