import { getAllProductCollections } from "@/api/products";
import { getBlogs } from "@/api/blogs";
import { faqData } from "@/config/data/faqs";

const BASE_URL = "https://mfpackages.com";

export const revalidate = 3600; // Refresh hourly from live Firestore data

const PRINTING_METHODS = [
  {
    id: "gravure",
    name: "Gravure Printing",
    moq: "40,000–60,000 PCS (size-dependent)",
    timeline: "30–45 business days",
    summary: "Up to 10-color photographic and gradient rotogravure printing for high-volume runs.",
  },
  {
    id: "screen",
    name: "Screen Printing",
    moq: "1,000 PCS",
    timeline: "10–15 business days",
    summary: "Bold, opaque spot-color logo printing with no cylinder charges on stock pouches.",
  },
  {
    id: "offset",
    name: "Offset Printing",
    moq: "1,000 PCS",
    timeline: "15–20 business days",
    summary: "Pantone-matched high-resolution printing for paper, board, and flexible films.",
  },
  {
    id: "single-pass",
    name: "Single Pass Digital Printing",
    moq: "500 PCS",
    timeline: "5–10 business days",
    summary: "Plateless full-color digital inkjet printing for short runs, proofs, and rapid launches.",
  },
];

export async function GET() {
  let collections = [];
  let blogs = [];

  try {
    collections = await getAllProductCollections();
  } catch (err) {
    console.error("Error loading product collections for llms.txt:", err);
  }

  try {
    blogs = await getBlogs();
  } catch (err) {
    console.error("Error loading blogs for llms.txt:", err);
  }

  const lines = [
    "# MF Packages",
    "",
    "> Wholesale flexible packaging manufacturer and custom pouch printing supplier operating since 2018 across the USA (MF-Packages LLC), China (manufacturing), and Karachi, Pakistan (custom printing, sales & global distribution). ISO 9001, ISO 14001, FDA, and FSC certified.",
    "",
    "## Core Facts",
    "- **Canonical Website:** https://mfpackages.com",
    "- **Structured Wholesale Pricing:** https://mfpackages.com/pricing.md",
    "- **In-Stock MOQ:** 50 PCS per size (dispatched in 2–3 working days)",
    "- **Custom Printed MOQ:** 1,000 PCS per size (No Cylinder Charges on stock sizes; lower startup options available via Single Pass digital printing)",
    "- **Printing Capabilities:** Gravure, Screen, Offset, Single Pass Digital (plus HP Indigo 25k/20000s/6900s & Heidelberg 7-color + 1 UV offset)",
    "- **Certifications:** ISO 9001, ISO 14001, FDA food-contact safe, FSC certified Kraft paper",
    "- **Global Shipping:** Express worldwide delivery via DHL, UPS, FedEx, Aramex, and DPEX",
    "- **Karachi Office:** Suit #9, Rafiq Mansion, Jethamal Road, Karachi, Pakistan",
    "- **Contact:** +92 332 2464729 | mfpackages0@gmail.com | https://mfpackages.com/contact",
    "",
    "## Primary Pages",
    `- [Home](${BASE_URL}/): Overview of biodegradable kraft stand-up pouches, coffee bags, retort pouches, certifications, and manufacturing process.`,
    `- [Shop Catalog](${BASE_URL}/shop): Browse all 13 flexible packaging categories and 32 wholesale pouch collections.`,
    `- [Wholesale Pricing Sheet (Markdown)](${BASE_URL}/pricing.md): Machine-readable wholesale unit pricing, size ranges, and printing MOQs.`,
    `- [Custom Printing Services](${BASE_URL}/printing): Compare Gravure, Screen, Offset, and Single Pass pouch printing with MOQs and lead times.`,
    `- [About MF Packages](${BASE_URL}/about): Company background (est. 2018), equipment fleet, sustainability certifications, and global logistics.`,
    `- [Packaging Blog](${BASE_URL}/blogs): Guides on eco-friendly kraft packaging, barrier films, and food safety compliance.`,
    `- [Contact & Free Quote](${BASE_URL}/contact): Request wholesale quotes, custom printing artwork checks, or physical pouch samples.`,
    "",
    "## Custom Printing Methods",
    ...PRINTING_METHODS.map(
      (m) =>
        `- [${m.name}](${BASE_URL}/printing/${m.id}): MOQ ${m.moq} | Lead time ${m.timeline} — ${m.summary}`,
    ),
    "",
  ];

  if (collections.length > 0) {
    lines.push(`## Product Catalog (${collections.length} Collections)`);
    for (const col of collections) {
      const sizeCount = col.variations?.length || 0;
      const categoryLabel = col.category ? `${col.category} — ` : "";
      const priceLabel =
        Number.isFinite(col.minPrice) && Number.isFinite(col.maxPrice)
          ? col.minPrice === col.maxPrice
            ? `PKR ${col.minPrice}/pc`
            : `PKR ${col.minPrice}–${col.maxPrice}/pc`
          : "Wholesale tiered pricing";
      lines.push(
        `- [${col.displayName}](${BASE_URL}/shop/${col.slug}): ${categoryLabel}${sizeCount} ${sizeCount === 1 ? "size" : "sizes"}, ${priceLabel}`,
      );
    }
    lines.push("");
  }

  if (blogs.length > 0) {
    lines.push("## Packaging Guides & Articles");
    for (const blog of blogs) {
      if (!blog.id || !blog.title) continue;
      const excerpt = blog.excerpt ? `: ${blog.excerpt.trim()}` : "";
      lines.push(
        `- [${blog.title.trim()}](${BASE_URL}/blogs/${encodeURIComponent(blog.id.trim())})${excerpt}`,
      );
    }
    lines.push("");
  }

  lines.push("## Frequently Asked Questions");
  for (const item of faqData) {
    const cleanAnswer = item.answer.replace(/\s*\n\s*/g, " ").trim();
    lines.push(`- **${item.question}** ${cleanAnswer}`);
  }
  lines.push("");

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
