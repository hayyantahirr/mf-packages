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

const BLOGS_COLLECTION = "blogs";
const PAGE_SIZE = 500;

/**
 * Fetch all blog posts ordered by date (descending), with paginated fallback.
 */
export async function getBlogs() {
  const blogsRef = collection(db, BLOGS_COLLECTION);

  try {
    const q = query(blogsRef, orderBy("date", "desc"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(serializeFirestoreDoc);
  } catch (err) {
    console.error("Error fetching ordered blogs, falling back to paginated:", err);
    const allDocs = [];
    let lastDoc = null;

    while (true) {
      const q = lastDoc
        ? query(
            blogsRef,
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(PAGE_SIZE),
          )
        : query(blogsRef, orderBy(documentId()), limit(PAGE_SIZE));

      const snapshot = await getDocs(q);
      if (snapshot.empty) break;

      for (const docSnap of snapshot.docs) {
        allDocs.push(serializeFirestoreDoc(docSnap));
      }

      if (snapshot.docs.length < PAGE_SIZE) break;
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
    }

    return allDocs;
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
