import { db } from "@/config/firebase";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";

const ORDERS_COLLECTION = "orders";

/**
 * Save a new order document to Firestore.
 * Returns the created Firestore document reference.
 */
export async function createOrder(orderData) {
  return addDoc(collection(db, ORDERS_COLLECTION), {
    ...orderData,
    createdAt: serverTimestamp(),
  });
}
