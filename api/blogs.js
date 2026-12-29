import { db } from "@/config/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
} from "firebase/firestore";
import { serializeFirestoreDoc } from "./serializers";

const BLOGS_COLLECTION = "blogs";

/**
 * Fetch all blog posts ordered by date (descending).
 * Falls back to an unordered query if the date index/field is missing.
 */
export async function getBlogs() {
  const blogsRef = collection(db, BLOGS_COLLECTION);

  try {
    const q = query(blogsRef, orderBy("date", "desc"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(serializeFirestoreDoc);
  } catch (err) {
    console.error("Error fetching ordered blogs, falling back to unordered:", err);
    const querySnapshot = await getDocs(blogsRef);
    return querySnapshot.docs.map(serializeFirestoreDoc);
  }
}

/**
 * Fetch a single blog post by its Firestore document ID.
 * Returns null if the document does not exist.
 */
export async function getBlogById(id) {
  const blogDoc = await getDoc(doc(db, BLOGS_COLLECTION, id));

  if (!blogDoc.exists()) {
    return null;
  }

  return serializeFirestoreDoc(blogDoc);
}
