import { db } from "@/config/firebase";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";

const CONTACTS_COLLECTION = "contacts";

/**
 * Save a new contact / quote inquiry to Firestore.
 * Returns the created Firestore document reference.
 */
export async function submitContactForm(formData) {
  return addDoc(collection(db, CONTACTS_COLLECTION), {
    ...formData,
    isSeen: false,
    createdAt: serverTimestamp(),
  });
}
