import { getAllProductCollections } from "@/api/products";
import { getBlogs } from "@/api/blogs";
import { getOptimizedImageUrl } from "@/config/utils/imageUtils";
import samplesRegistry from "@/component/printing/samples-registry.json";

const BASE_URL = "https://mfpackages.com";
const PRINTING_METHOD_IDS = ["gravure", "screen", "offset", "single-pass"];

export const revalidate = 3600; // Revalidate sitemap every hour

function toValidDate(value, fallback) {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

/**
 * Normalize a relative or external image URL to an absolute, encoded HTTPS URL
 * suitable for Google's XML Image Sitemap (<image:loc>).
 */
function toAbsoluteImageUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const optimized = getOptimizedImageUrl(trimmed, { width: 1200 });
    return optimized.replace(/ /g, "%20");
  }

  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const encodedPath = normalizedPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${BASE_URL}${encodedPath}`;
}

function uniqueImageUrls(urls, maxCount = 6) {
  const result = [];
  const seen = new Set();
  for (const raw of urls) {
    const abs = toAbsoluteImageUrl(raw);
    if (!abs || seen.has(abs)) continue;
    seen.add(abs);
    result.push(abs);
    if (result.length >= maxCount) break;
  }
  return result;
}

export default async function sitemap() {
  const now = new Date();
  const seen = new Set();
  const entries = [];

  const addEntry = ({
    url,
    lastModified = now,
    changeFrequency,
    priority,
    images = [],
  }) => {
    if (!url || seen.has(url)) return;
    seen.add(url);

    const cleanImages = uniqueImageUrls(images);
    entries.push({
      url,
      lastModified,
      changeFrequency,
      priority,
      ...(cleanImages.length > 0 ? { images: cleanImages } : {}),
    });
  };

  // 1. Core static routes with key brand & hero visuals
  const staticRoutes = [
    {
      path: "",
      changeFrequency: "weekly",
      priority: 1.0,
      images: [
        "/home_banner.webp",
        "/hero-ai-images/trans_kraft_paper_mockup.webp",
        "/hero-ai-images/coffee_pouch_mockup.webp",
      ],
    },
    {
      path: "/shop",
      changeFrequency: "daily",
      priority: 0.9,
      images: [
        "/categories_banner.webp",
        "/categories/kraft_paper_pouches.webp",
        "/categories/coffee_pouch.webp",
        "/categories/flat_bottom_pouches.webp",
      ],
    },
    {
      path: "/printing",
      changeFrequency: "monthly",
      priority: 0.8,
      images: ["/printing-engineer.webp"],
    },
    {
      path: "/blogs",
      changeFrequency: "weekly",
      priority: 0.8,
      images: ["/about/eco_packaging.webp"],
    },
    {
      path: "/about",
      changeFrequency: "monthly",
      priority: 0.7,
      images: [
        "/about/factory.webp",
        "/about/eco_packaging.webp",
        "/about/global_shipping.webp",
      ],
    },
    {
      path: "/contact",
      changeFrequency: "monthly",
      priority: 0.7,
      images: [],
    },
  ];

  for (const route of staticRoutes) {
    addEntry({
      url: `${BASE_URL}${route.path}`,
      lastModified: now,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
      images: route.images,
    });
  }

  // 2. Printing method sample pages with sample gallery images
  for (const methodId of PRINTING_METHOD_IDS) {
    const registryKey = methodId === "screen" ? "screen_printing" : methodId;
    const sampleImages = Array.isArray(samplesRegistry[registryKey])
      ? samplesRegistry[registryKey].slice(0, 6)
      : [];

    addEntry({
      url: `${BASE_URL}/printing/${encodeURIComponent(methodId)}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
      images: sampleImages,
    });
  }

  // 3. Canonical product collection routes (/shop/[clean-hyphenated-slug])
  // with product imagery for Google Images discovery.
  try {
    const collections = await getAllProductCollections();

    for (const collection of collections) {
      if (!collection.slug) continue;

      const productImages = [
        collection.genImage,
        collection.mainImage,
        ...(collection.variations || []).map((v) => v.mainImage),
      ];

      addEntry({
        url: `${BASE_URL}/shop/${collection.slug}`,
        lastModified: toValidDate(collection.lastModified, now),
        changeFrequency: "weekly",
        priority: 0.8,
        images: productImages,
      });
    }
  } catch (err) {
    console.error("Error fetching product collections for sitemap:", err);
  }

  // 4. Dynamic blog post routes (/blogs/[id]) with article cover image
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
        images: blog.image ? [blog.image] : [],
      });
    }
  } catch (err) {
    console.error("Error fetching blogs for sitemap:", err);
  }

  return entries;
}
