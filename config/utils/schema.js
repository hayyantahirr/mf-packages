import { getOptimizedImageUrl } from "@/config/utils/imageUtils";

export const SITE_URL = "https://mfpackages.com";
export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const LOCAL_BUSINESS_ID = `${SITE_URL}/#localbusiness`;

/**
 * Safely convert any string/relative path to an absolute HTTPS URL.
 */
export function toAbsoluteUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return `${SITE_URL}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

/**
 * Safely convert an image URL (Cloudinary or local) to an absolute HTTPS URL.
 */
export function toAbsoluteImage(rawUrl, width = 1200) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return getOptimizedImageUrl(trimmed, { width });
  }

  return `${SITE_URL}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

/**
 * Safely coerce a numeric value into a valid positive price number (never throws).
 */
export function toValidPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(2));
}

/**
 * Safely parse a date string into ISO 8601 format (returns null if invalid).
 */
export function toIsoDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Site-wide Organization + WebSite + LocalBusiness @graph on canonical https://mfpackages.com.
 * Note: Intentionally omits retired SearchAction sitelinks search box.
 */
export function buildSiteGraphSchema() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: "MF Packages",
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/logo.webp`,
        },
        image: `${SITE_URL}/home_banner.webp`,
        description:
          "Wholesale flexible packaging manufacturer and custom pouch printing supplier operating since 2018 with manufacturing in Chaozhou, China and custom printing & distribution in Karachi, Pakistan.",
        foundingDate: "2018",
        email: "mfpackages0@gmail.com",
        telephone: "+92-332-2464729",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Suit #9, Rafiq Mansion, Jethamal Road",
          addressLocality: "Karachi",
          addressRegion: "Sindh",
          addressCountry: "PK",
        },
        sameAs: [
          "https://www.facebook.com/MFPackages",
          "https://www.instagram.com/mfpackages/",
        ],
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: "+92-332-2464729",
            email: "mfpackages0@gmail.com",
            contactType: "sales",
            areaServed: ["PK", "US", "CN", "GB", "AE"],
            availableLanguage: ["English", "Urdu"],
          },
        ],
      },
      {
        "@type": "LocalBusiness",
        "@id": LOCAL_BUSINESS_ID,
        name: "MF Packages",
        url: SITE_URL,
        image: `${SITE_URL}/about/factory.webp`,
        logo: `${SITE_URL}/logo.webp`,
        telephone: "+92-332-2464729",
        email: "mfpackages0@gmail.com",
        priceRange: "$$",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Suit #9, Rafiq Mansion, Jethamal Road",
          addressLocality: "Karachi",
          addressRegion: "Sindh",
          addressCountry: "PK",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: 24.857349,
          longitude: 67.013493,
        },
        openingHoursSpecification: [
          {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: [
              "Monday",
              "Tuesday",
              "Wednesday",
              "Thursday",
              "Friday",
              "Saturday",
              "Sunday",
            ],
            opens: "00:00",
            closes: "23:59",
          },
        ],
        sameAs: [
          "https://www.facebook.com/MFPackages",
          "https://www.instagram.com/mfpackages/",
        ],
        parentOrganization: {
          "@id": ORG_ID,
        },
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: "MF Packages",
        publisher: {
          "@id": ORG_ID,
        },
      },
    ],
  };
}

/**
 * BreadcrumbList JSON-LD matching visible <Breadcrumbs /> items.
 * items: Array<{ label: string, href?: string }>
 */
export function buildBreadcrumbSchema(items = []) {
  if (!Array.isArray(items) || items.length === 0) return null;

  const listItems = items
    .filter((item) => item && typeof item.label === "string" && item.label.trim())
    .map((item, idx) => {
      const entry = {
        "@type": "ListItem",
        position: idx + 1,
        name: item.label.trim(),
      };
      const itemUrl = item.href ? toAbsoluteUrl(item.href) : null;
      if (itemUrl) {
        entry.item = itemUrl;
      }
      return entry;
    });

  if (listItems.length === 0) return null;

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: listItems,
  };
}

/**
 * Product + AggregateOffer JSON-LD for canonical product collection pages (/shop/[slug]).
 * 100% null-safe against missing prices, images, or descriptions in Firestore.
 */
export function buildProductCollectionSchema({
  name,
  slug,
  description,
  category,
  images = [],
  minPrice,
  maxPrice,
  offerCount = 0,
  hasInStock = false,
}) {
  if (!name || !slug) return null;

  const canonicalUrl = `${SITE_URL}/shop/${slug}`;
  const cleanImages = Array.from(
    new Set(images.map((img) => toAbsoluteImage(img)).filter(Boolean)),
  ).slice(0, 6);

  const lowPrice = toValidPrice(minPrice);
  const highPrice = toValidPrice(maxPrice);

  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${canonicalUrl}#product`,
    name: String(name).trim(),
    url: canonicalUrl,
    description:
      (typeof description === "string" && description.trim()) ||
      `Wholesale ${String(name).trim()} with tiered pricing and custom Gravure or Screen logo printing from 1,000 PCS MOQ by MF Packages.`,
    brand: {
      "@type": "Brand",
      name: "MF Packages",
    },
    manufacturer: {
      "@id": ORG_ID,
    },
  };

  if (category && typeof category === "string" && category.trim()) {
    schema.category = category.trim();
  }

  if (cleanImages.length > 0) {
    schema.image = cleanImages;
  }

  if (lowPrice !== null) {
    schema.offers = {
      "@type": "AggregateOffer",
      url: canonicalUrl,
      priceCurrency: "PKR",
      lowPrice,
      highPrice: highPrice !== null && highPrice >= lowPrice ? highPrice : lowPrice,
      ...(offerCount > 0 ? { offerCount: Number(offerCount) } : {}),
      availability: hasInStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: {
        "@id": ORG_ID,
      },
    };
  }

  return schema;
}

/**
 * Product + Offer JSON-LD for individual variation pages (/shop/[slug]/[id]).
 * Null-safe and links canonical URL back to parent collection.
 */
export function buildProductVariationSchema({
  product,
  name,
  slug,
  unitPrice,
  images = [],
}) {
  if (!product || !name || !slug) return null;

  const collectionUrl = `${SITE_URL}/shop/${slug}`;
  const variationUrl = `${collectionUrl}/${encodeURIComponent(String(product.id || "").trim())}`;
  const cleanImages = Array.from(
    new Set(images.map((img) => toAbsoluteImage(img)).filter(Boolean)),
  ).slice(0, 6);

  const validPrice = toValidPrice(unitPrice);
  const sizeLabel = product.size ? String(product.size).trim() : "";

  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: sizeLabel ? `${String(name).trim()} (${sizeLabel} CM)` : String(name).trim(),
    url: variationUrl,
    sku: product.id ? String(product.id).trim() : undefined,
    description:
      (typeof product.genDescription === "string" && product.genDescription.trim()) ||
      `Wholesale ${String(name).trim()}${sizeLabel ? ` (${sizeLabel} CM)` : ""} with tiered pricing and custom logo printing from MF Packages.`,
    brand: {
      "@type": "Brand",
      name: "MF Packages",
    },
    manufacturer: {
      "@id": ORG_ID,
    },
  };

  if (product.category && typeof product.category === "string") {
    schema.category = product.category.trim();
  }

  if (sizeLabel) {
    schema.size = `${sizeLabel} CM`;
  }

  if (cleanImages.length > 0) {
    schema.image = cleanImages;
  }

  if (validPrice !== null) {
    schema.offers = {
      "@type": "Offer",
      url: variationUrl,
      priceCurrency: "PKR",
      price: validPrice,
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@id": ORG_ID,
      },
    };
  }

  return schema;
}

/**
 * FAQPage semantic JSON-LD matching visible FAQs on the page.
 * Note: Google retired FAQ rich results in May 2026; this provides clean
 * Schema.org Q&A semantics for AI search engines (AEO/GEO).
 */
export function buildFaqSchema(faqs = []) {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;

  const mainEntity = faqs
    .filter(
      (item) =>
        item &&
        typeof item.question === "string" &&
        item.question.trim() &&
        typeof item.answer === "string" &&
        item.answer.trim(),
    )
    .map((item) => ({
      "@type": "Question",
      name: item.question.trim(),
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer.replace(/\s*\n\s*/g, " ").trim(),
      },
    }));

  if (mainEntity.length === 0) return null;

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity,
  };
}

/**
 * BlogPosting JSON-LD for /blogs/[id] articles.
 */
export function buildBlogPostingSchema({ blog, id }) {
  if (!blog || !id || !blog.title) return null;

  const articleUrl = `${SITE_URL}/blogs/${encodeURIComponent(String(id).trim())}`;
  const coverImage = toAbsoluteImage(
    blog.image || "/about/eco_packaging.webp",
    1200,
  );
  const datePublished = toIsoDate(blog.date || blog.createdAt);
  const dateModified = toIsoDate(blog.updatedAt || blog.date || blog.createdAt);

  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: String(blog.title).trim(),
    description:
      (typeof blog.excerpt === "string" && blog.excerpt.trim()) ||
      `Read ${String(blog.title).trim()} on the MF Packages flexible packaging blog.`,
    url: articleUrl,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
    author: {
      "@type": "Organization",
      "@id": ORG_ID,
      name: "MF Packages",
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      "@id": ORG_ID,
      name: "MF Packages",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/logo.webp`,
      },
    },
  };

  if (coverImage) {
    schema.image = [coverImage];
  }
  if (datePublished) {
    schema.datePublished = datePublished;
  }
  if (dateModified) {
    schema.dateModified = dateModified;
  }
  if (blog.category && typeof blog.category === "string") {
    schema.articleSection = blog.category.trim();
  }

  return schema;
}

/**
 * Service JSON-LD for /printing and /printing/[method].
 */
export function buildPrintingServiceSchema({
  name,
  description,
  path,
  image,
}) {
  if (!name || !path) return null;

  const serviceUrl = toAbsoluteUrl(path);
  const imageUrl = toAbsoluteImage(image || "/printing-engineer.webp", 1200);

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: String(name).trim(),
    serviceType: "Custom Flexible Packaging Printing",
    description: String(description || "").trim(),
    url: serviceUrl,
    ...(imageUrl ? { image: imageUrl } : {}),
    provider: {
      "@id": ORG_ID,
    },
    areaServed: "Worldwide",
  };
}
