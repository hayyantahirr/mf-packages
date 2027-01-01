import { getAllProductCollections } from "@/api/products";
import { calculateTieredPrice } from "@/config/utils/pricing";

const BASE_URL = "https://mfpackages.com";

export const revalidate = 3600; // Refresh hourly from live Firestore inventory

export async function GET() {
  let collections = [];
  try {
    collections = await getAllProductCollections();
  } catch (err) {
    console.error("Error loading products for pricing.md:", err);
  }

  const lines = [
    "# Pricing & Wholesale MOQ Guide — MF Packages",
    "",
    "> Live wholesale pouch pricing (base currency: PKR per piece) and custom printing minimum order quantities from MF Packages (https://mfpackages.com). USD, EUR, GBP, AED, and SAR conversions are available on the storefront.",
    "",
    "## Order Tiers & General Terms",
    "- **In-Stock Plain Pouches MOQ:** 50 PCS per size (tiered discounts at 50, 100, 500, and 1,000+ PCS)",
    "- **In-Stock Dispatch Time:** 2–3 working days",
    "- **Custom Logo Printing MOQ (Screen / Offset):** 1,000 PCS per size — **No Cylinder Charges** on stock sizes",
    "- **Custom Printing Lead Time (Screen):** 10–15 business days",
    "- **High-Volume Gravure Printing MOQ:** 40,000–60,000 PCS (30–45 business days)",
    "- **Short-Run Digital Single Pass Printing:** 500 PCS (5–10 business days, no plates/cylinders)",
    "- **Samples:** Free in-stock samples available (buyer covers international express shipping)",
    "- **Shipping Carriers:** DHL, UPS, FedEx, Aramex, DPEX (no P.O. boxes or APO/FPO addresses)",
    "- **Quotes & Custom Sizing:** https://mfpackages.com/contact | mfpackages0@gmail.com | +92 332 2464729",
    "",
    "## Custom Printing Methods Summary",
    "",
    "| Printing Method | Minimum Order Qty | Lead Time | Plate / Cylinder Setup | Best For |",
    "| --- | --- | --- | --- | --- |",
    "| [Single Pass Digital](https://mfpackages.com/printing/single-pass) | 500 PCS | 5–10 business days | None (plateless) | Short runs, prototypes, seasonal launches |",
    "| [Screen Printing](https://mfpackages.com/printing/screen) | 1,000 PCS | 10–15 business days | Mesh screen (No cylinder charges) | Bold 1–3 spot color logos on stock pouches |",
    "| [Offset Printing](https://mfpackages.com/printing/offset) | 1,000 PCS | 15–20 business days | Metal plates | Pantone-matched fine detail on paper & film |",
    "| [Gravure Printing](https://mfpackages.com/printing/gravure) | 40,000–60,000 PCS | 30–45 business days | Engraved cylinders | Up to 10-color photographic mass production |",
    "",
  ];

  if (collections.length > 0) {
    lines.push("## Wholesale Product Catalog Pricing (PKR / Piece)");
    lines.push("");
    lines.push(
      "| Product Collection | Category | Available Sizes | 50 PCS Rate Range (PKR) | 1,000 PCS Rate Range (PKR) | URL |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- |");

    for (const col of collections) {
      const vars = col.variations || [];
      const sizes = vars
        .map((v) => (v.size ? `${v.size} CM` : null))
        .filter(Boolean);
      const sizeSummary =
        sizes.length > 3
          ? `${sizes[0]} to ${sizes[sizes.length - 1]} (${sizes.length} sizes)`
          : sizes.join(", ") || "Standard";

      const rates50 = vars
        .map((v) =>
          Number(
            calculateTieredPrice(50, v.price, v.useTieredPricing, v.tieredPrices),
          ),
        )
        .filter((n) => Number.isFinite(n) && n > 0);
      const rates1000 = vars
        .map((v) =>
          Number(
            calculateTieredPrice(1000, v.price, v.useTieredPricing, v.tieredPrices),
          ),
        )
        .filter((n) => Number.isFinite(n) && n > 0);

      const fmtRange = (arr) => {
        if (!arr.length) return "Contact for quote";
        const min = Math.min(...arr);
        const max = Math.max(...arr);
        return min === max ? `PKR ${min}` : `PKR ${min}–${max}`;
      };

      const safeName = col.displayName.replace(/\|/g, "-");
      const safeCat = (col.category || "Flexible Packaging").replace(/\|/g, "-");

      lines.push(
        `| ${safeName} | ${safeCat} | ${sizeSummary} | ${fmtRange(rates50)} | ${fmtRange(rates1000)} | ${BASE_URL}/shop/${col.slug} |`,
      );
    }
    lines.push("");
  }

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
