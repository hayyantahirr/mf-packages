import { db } from "@/config/firebase";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { getGoogleAccessToken, getGoogleServiceAccountCredentials } from "./googleAuth";

const FIRESTORE_SCOPE = "https://www.googleapis.com/auth/datastore";

/**
 * Decodes a Firestore REST API typed value into a plain JavaScript value.
 */
function decodeFirestoreRestValue(val) {
  if (!val || typeof val !== "object") return null;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("timestampValue" in val) return val.timestampValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    const list = val.arrayValue?.values || [];
    return list.map(decodeFirestoreRestValue);
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return null;
}

function decodeFirestoreRestDoc(restDoc) {
  const nameParts = String(restDoc.name || "").split("/");
  const id = nameParts[nameParts.length - 1] || "";
  const fields = restDoc.fields || {};
  const result = { id };
  for (const [key, val] of Object.entries(fields)) {
    result[key] = decodeFirestoreRestValue(val);
  }
  return result;
}

function parseTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && typeof value.toDate === "function") {
    return value.toDate();
  }
  if (typeof value === "object" && "seconds" in value) {
    return new Date(Number(value.seconds) * 1000);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeSdkDoc(docSnap) {
  const data = docSnap.data() || {};
  const createdDate = parseTimestamp(data.createdAt);
  return {
    id: docSnap.id,
    ...data,
    createdAt: createdDate ? createdDate.toISOString() : null,
  };
}

/**
 * Fetches a single document from Firestore.
 * Uses the Firebase client SDK first; if Firestore security rules deny unauthenticated reads
 * and a Google Service Account is configured, automatically falls back to authenticated REST.
 */
export async function fetchFirestoreDocumentById(collectionName, docId) {
  if (!docId || typeof docId !== "string") {
    return { ok: false, data: null, permissionDenied: false };
  }

  try {
    const snap = await getDoc(doc(db, collectionName, docId));
    if (!snap.exists()) {
      return { ok: true, data: null, permissionDenied: false };
    }
    return { ok: true, data: normalizeSdkDoc(snap), permissionDenied: false };
  } catch (err) {
    const isPermDenied =
      err?.code === "permission-denied" ||
      String(err?.message || "").toLowerCase().includes("permission");

    if (!isPermDenied) {
      return { ok: false, data: null, permissionDenied: false, error: err?.message };
    }

    // Try authenticated Firestore REST API if a service account is available
    const creds = getGoogleServiceAccountCredentials();
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || creds?.projectId;
    if (!creds || !projectId) {
      return { ok: false, data: null, permissionDenied: true };
    }

    try {
      const token = await getGoogleAccessToken([FIRESTORE_SCOPE]);
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId,
      )}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(
        docId,
      )}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 404) {
        return { ok: true, data: null, permissionDenied: false };
      }
      if (!res.ok) {
        return { ok: false, data: null, permissionDenied: res.status === 403 };
      }
      const restDoc = await res.json();
      return { ok: true, data: decodeFirestoreRestDoc(restDoc), permissionDenied: false };
    } catch {
      return { ok: false, data: null, permissionDenied: true };
    }
  }
}

async function fetchAllCollectionDocsViaRest(collectionName) {
  const creds = getGoogleServiceAccountCredentials();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || creds?.projectId;
  if (!creds || !projectId) {
    throw new Error(
      "Firestore rules blocked reading collection and GOOGLE_SERVICE_ACCOUNT credentials are not set.",
    );
  }

  const token = await getGoogleAccessToken([FIRESTORE_SCOPE]);
  const docs = [];
  let pageToken = "";

  while (true) {
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId,
    )}/databases/(default)/documents/${encodeURIComponent(collectionName)}?pageSize=300${
      pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
    }`;

    const res = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Firestore REST error (${res.status}): ${txt.slice(0, 160)}`);
    }

    const payload = await res.json();
    if (Array.isArray(payload.documents)) {
      for (const d of payload.documents) {
        docs.push(decodeFirestoreRestDoc(d));
      }
    }

    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }

  return docs;
}

async function fetchCollectionDocs(collectionName) {
  try {
    const snapshot = await getDocs(collection(db, collectionName));
    return snapshot.docs.map(normalizeSdkDoc);
  } catch (err) {
    const isPermDenied =
      err?.code === "permission-denied" ||
      String(err?.message || "").toLowerCase().includes("permission");
    if (isPermDenied) {
      return fetchAllCollectionDocsViaRest(collectionName);
    }
    throw err;
  }
}

function aggregateWindow(orders, contacts, startMs, endMs) {
  const windowOrders = orders.filter((o) => {
    const dt = parseTimestamp(o.createdAt);
    if (!dt) return false;
    const ms = dt.getTime();
    return ms >= startMs && ms < endMs;
  });

  const windowContacts = contacts.filter((c) => {
    const dt = parseTimestamp(c.createdAt);
    if (!dt) return false;
    const ms = dt.getTime();
    return ms >= startMs && ms < endMs;
  });

  let revenuePKR = 0;
  const productMap = new Map();

  for (const order of windowOrders) {
    const orderTotal = Number(order.totalAmountPKR ?? order.totalAmountConverted ?? 0);
    if (Number.isFinite(orderTotal)) {
      revenuePKR += orderTotal;
    }

    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const name = String(item?.name || "Unnamed Product").trim();
      const qty = Number(item?.quantity || 0);
      const basePkr = Number(item?.basePricePKR || 0);
      const lineRev =
        Number.isFinite(basePkr) && basePkr > 0
          ? basePkr * (Number.isFinite(qty) ? qty : 1)
          : Number(item?.totalPriceConverted || 0);

      const entry = productMap.get(name) || { name, units: 0, revenuePKR: 0 };
      entry.units += Number.isFinite(qty) ? qty : 0;
      entry.revenuePKR += Number.isFinite(lineRev) ? lineRev : 0;
      productMap.set(name, entry);
    }
  }

  const orderCount = windowOrders.length;
  const avgOrderValuePKR = orderCount > 0 ? revenuePKR / orderCount : 0;
  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenuePKR - a.revenuePKR || b.units - a.units)
    .slice(0, 5);

  const unreadInquiries = windowContacts.filter((c) => c.isSeen === false).length;
  const recentInquirySubjects = windowContacts
    .sort((a, b) => {
      const ta = parseTimestamp(a.createdAt)?.getTime() || 0;
      const tb = parseTimestamp(b.createdAt)?.getTime() || 0;
      return tb - ta;
    })
    .map((c) => String(c.subject || "").trim())
    .filter(Boolean)
    .slice(0, 5);

  return {
    orderCount,
    revenuePKR,
    avgOrderValuePKR,
    topProducts,
    inquiryCount: windowContacts.length,
    unreadInquiries,
    recentInquirySubjects,
  };
}

/**
 * Collects monthly business metrics from Firestore `orders` and `contacts` collections.
 */
export async function getMonthlyFirestoreMetrics(period) {
  try {
    const [orders, contacts] = await Promise.all([
      fetchCollectionDocs("orders"),
      fetchCollectionDocs("contacts"),
    ]);

    const current = aggregateWindow(
      orders,
      contacts,
      period.startTimestampMs,
      period.endExclusiveTimestampMs,
    );

    const previous = aggregateWindow(
      orders,
      contacts,
      period.previousStartTimestampMs,
      period.previousEndExclusiveTimestampMs,
    );

    return {
      ok: true,
      current,
      previous,
    };
  } catch (err) {
    console.error("[MonthlyReport][Firestore] Error:", err?.message || err);
    return {
      ok: false,
      error: err?.message || "Failed to read Firestore orders and contacts.",
    };
  }
}
