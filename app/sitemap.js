import { getAllProductCollections } from "@/api/products";
import { getBlogs } from "@/api/blogs";

const BASE_URL = "https://mfpackages.com";
const PRINTING_METHOD_IDS = ["gravure", "screen", "offset", "single-pass"];

export const revalidate = 3600; // Revalidate sitemap every hour

function toValidDate(value, fallback) {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap() {
  const now = new Date();
  const seen = new Set();
  const entries = [];

  const addEntry = ({ url, lastModified = now, changeFrequency, priority }) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    entries.push({
      url,
      lastModified,
      changeFrequency,
      priority,
    });
  };

  // 1. Core static routes
  const staticRoutes = [
    { path: "", changeFrequency: "weekly", priority: 1.0 },
    { path: "/shop", changeFrequency: "daily", priority: 0.9 },
    { path: "/printing", changeFrequency: "monthly", priority: 0.8 },
    { path: "/blogs", changeFrequency: "weekly", priority: 0.8 },
    { path: "/about", changeFrequency: "monthly", priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  ];

  for (const route of staticRoutes) {
    addEntry({
      url: `${BASE_URL}${route.path}`,
      lastModified: now,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    });
  }

  // 2. Printing method sample pages
  for (const methodId of PRINTING_METHOD_IDS) {
    addEntry({
      url: `${BASE_URL}/printing/${encodeURIComponent(methodId)}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  // 3. Canonical product collection routes (/shop/[clean-hyphenated-slug])
  // Individual size variation URLs (/shop/[slug]/[id]) canonicalize to their parent
  // collection to prevent keyword cannibalization and are intentionally omitted here.
  try {
    const collections = await getAllProductCollections();

    for (const collection of collections) {
      if (!collection.slug) continue;

      addEntry({
        url: `${BASE_URL}/shop/${collection.slug}`,
        lastModified: toValidDate(collection.lastModified, now),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch (err) {
    console.error("Error fetching product collections for sitemap:", err);
  }

  // 4. Dynamic blog post routes (/blogs/[id])
  try {
    const blogs = await getBlogs();
    for (const blog of blogs) {
      const cleanId = typeof blog.id === "string" ? blog.id.trim() : "";
      if (!cleanId) continue;

      addEntry({
        url: `${BASE_URL}/blogs/${encodeURIComponent(cleanId)}`,
        lastModified: toValidDate(blog.updatedAt || blog.date, now),
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  } catch (err) {
    console.error("Error fetching blogs for sitemap:", err);
  }

  return entries;
}
