import { getProducts } from "@/api/products";
import { getBlogs } from "@/api/blogs";

const BASE_URL = "https://mfpackages.com";
const PRINTING_METHOD_IDS = ["gravure", "screen", "offset", "single-pass"];

export const revalidate = 36000; // Revalidate sitemap every hour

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

  // 3. Dynamic product collection & variation routes (paginated via getProducts)
  try {
    const products = await getProducts();
    const productCollections = new Map();

    for (const product of products) {
      const cleanName =
        typeof product.name === "string" ? product.name.trim() : "";
      if (!cleanName) continue;

      const productDate = toValidDate(
        product.updatedAt || product.createdAt,
        now,
      );

      const existingDate = productCollections.get(cleanName);
      if (!existingDate || productDate > existingDate) {
        productCollections.set(cleanName, productDate);
      }
    }

    // Add deduplicated product collection pages (/shop/[productName])
    for (const [cleanName, lastModified] of productCollections.entries()) {
      addEntry({
        url: `${BASE_URL}/shop/${encodeURIComponent(cleanName)}`,
        lastModified,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    // Add individual product variation pages (/shop/[productName]/[productId])
    for (const product of products) {
      const cleanName =
        typeof product.name === "string" ? product.name.trim() : "";
      const cleanId = typeof product.id === "string" ? product.id.trim() : "";
      if (!cleanName || !cleanId) continue;

      addEntry({
        url: `${BASE_URL}/shop/${encodeURIComponent(cleanName)}/${encodeURIComponent(cleanId)}`,
        lastModified: toValidDate(product.updatedAt || product.createdAt, now),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch (err) {
    console.error("Error fetching products for sitemap:", err);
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
