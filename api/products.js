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

/**
 * Fetch all products from Firestore.
 */
export async function getProducts() {
  const querySnapshot = await getDocs(collection(db, PRODUCTS_COLLECTION));
  return querySnapshot.docs.map(serializeFirestoreDoc);
}

/**
 * Fetch all size/price variations sharing the same product name.
 */
export async function getProductVariations(productName) {
  const q = query(
    collection(db, PRODUCTS_COLLECTION),
    where("name", "==", productName),
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(serializeFirestoreDoc);
}

/**
 * Fetch a single product variation by its Firestore document ID.
 * Returns null if the document does not exist.
 */
export async function getProductById(productId) {
  const docRef = doc(db, PRODUCTS_COLLECTION, productId);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) {
    return null;
  }

  return serializeFirestoreDoc(docSnap);
}
