/**
 * Converts a Firestore DocumentSnapshot into a plain serializable object
 * safe to pass from Next.js Server Components to Client Components.
 */
export function serializeFirestoreDoc(docSnap) {
  const data = docSnap.data();

  const serializedData = Object.entries(data).reduce((acc, [key, value]) => {
    if (value && typeof value === "object") {
      if (typeof value.toDate === "function") {
        acc[key] = value.toDate().toISOString();
      } else if ("seconds" in value) {
        acc[key] = new Date(value.seconds * 1000).toISOString();
      } else {
        acc[key] = value;
      }
    } else {
      acc[key] = value;
    }
    return acc;
  }, {});

  return {
    id: docSnap.id,
    ...serializedData,
  };
}
