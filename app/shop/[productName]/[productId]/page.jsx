import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  getProductById,
  getProductVariations,
  getRelatedCollections,
} from "@/api/products";
import { calculateTieredPrice } from "@/config/utils/pricing";
import { getOptimizedImageUrl } from "@/config/utils/imageUtils";
import {
  getProductCollectionPath,
  getProductVariationPath,
  slugifyProductName,
} from "@/config/utils/slugify";
import Breadcrumbs from "@/component/Breadcrumbs";
import JsonLd from "@/component/JsonLd";
import { buildProductVariationSchema } from "@/config/utils/schema";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ShieldCheck,
  Truck,
  Printer,
  FileText,
  Ruler,
} from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import ProductImageGallery from "@/component/shop/ProductImageGallery";
import ProductPricingSection from "@/component/shop/ProductPricingSection";
import CompareSizesButton from "@/component/shop/CompareSizesButton";

export async function generateMetadata({ params }) {
  const { productName: rawParam, productId } = await params;
  const fallbackSlug = slugifyProductName(decodeURIComponent(rawParam));

  try {
    const product = await getProductById(productId);
    if (product) {
      const cleanName = product.name || decodeURIComponent(rawParam).trim();
      const canonicalSlug = product.slug || fallbackSlug;
      const sizeLabel = product.size ? `${product.size} CM` : "";
      const title = sizeLabel ? `${cleanName} (${sizeLabel})` : cleanName;
      const description = `Wholesale tiered pricing, barrier material specs & custom logo printing for ${cleanName}${sizeLabel ? ` (${sizeLabel})` : ""} from 50 PCS in stock or 1,000 PCS printed.`;
      const ogImage = product.mainImage
        ? getOptimizedImageUrl(product.mainImage, { width: 1200 })
        : "/home_banner.webp";

      return {
        title,
        description,
        // Canonicalize size variations to their parent collection page to
        // consolidate ranking signals and eliminate variation cannibalization.
        alternates: {
          canonical: `/shop/${canonicalSlug}`,
        },
        openGraph: {
          type: "website",
          url: `https://mfpackages.com/shop/${canonicalSlug}`,
          title: `${title} | MF Packages`,
          description,
          images: [
            {
              url: ogImage,
              width: 1200,
              height: 630,
              alt: `${cleanName}${sizeLabel ? ` ${sizeLabel}` : ""} packaging pouch by MF Packages`,
            },
          ],
        },
        twitter: {
          card: "summary_large_image",
          title: `${title} | MF Packages`,
          description,
          images: [ogImage],
        },
      };
    }
  } catch (err) {
    console.error("Error generating product metadata:", err);
  }

  return {
    title: "Packaging Product Details",
    description:
      "Explore custom printed flexible packaging product specifications and wholesale pricing from MF Packages.",
  };
}

// Helper Component for Technical Specifications
function TechnicalSpecs({ product }) {
  return (
    <div className="space-y-8 text-left">
      <div className="flex items-center gap-2 text-brand-orange font-black text-xs uppercase tracking-[0.2em]">
        <FileText size={16} />
        Technical Specifications
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 items-start text-brand-dark">
        <div className="space-y-8">
          {/* Printing Specifications */}
          <div className="space-y-3 p-6 rounded-2xl bg-white border border-gray-100 group hover:border-brand-orange/30 transition-all shadow-sm">
            <div className="flex items-center gap-2 text-brand-dark/40 font-black text-[10px] uppercase tracking-widest">
              <Printer size={12} className="text-brand-orange" /> Printing
              Specifications
            </div>
            <div className="font-bold text-sm leading-relaxed">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between py-2 border-b border-gray-50">
                  <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                    Material Type
                  </span>
                  <span className="text-brand-dark text-sm font-black">
                    {typeof product.materialStructure === "object"
                      ? "Multi-Layer"
                      : product.materialStructure}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                    Cost:
                  </span>
                  <span className="text-brand-orange">
                    Rs. {product.printingPrice || "0"}
                  </span>
                  <span className="text-gray-400 text-[8px] uppercase">
                    per color per side
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                    Lead Time:
                  </span>
                  <span className="text-brand-dark">10 Working Days</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                    Minimum Order Quantity:
                  </span>
                  <span className="text-brand-dark">1,000 PCS</span>
                </div>
                <div className="bg-brand-orange/10 border border-brand-orange/20 px-3 py-1.5 rounded-lg inline-flex items-center gap-2 w-fit">
                  <CheckCircle2 size={12} className="text-brand-success" />
                  <span className="text-[10px] font-black uppercase text-brand-orange">
                    No Cylinder Charges
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Material Structure */}
          <div className="space-y-3 p-6 rounded-2xl bg-white border border-gray-100 group hover:border-brand-orange/30 transition-all shadow-sm">
            <div className="flex items-center gap-2 text-brand-dark/40 font-black text-[10px] uppercase tracking-widest">
              Material Structure
            </div>
            <div className="font-bold text-sm leading-relaxed">
              {typeof product.materialStructure === "object" ? (
                <div className="flex flex-col gap-2">
                  {Object.entries(product.materialStructure).map(
                    ([key, value]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0"
                      >
                        <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                          {key}
                        </span>
                        <span className="text-brand-dark text-sm font-black">
                          {value} Microns
                        </span>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <p className="text-brand-dark">
                  {product.materialStructure ||
                    "High-barrier multi-layer composite film."}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Size Guide */}
        <div className="space-y-3 p-6 rounded-2xl bg-white border border-gray-100 group hover:border-brand-orange/30 transition-all shadow-sm">
          <div className="flex items-center gap-2 text-brand-dark/40 font-black text-[10px] uppercase tracking-widest">
            Size Guide
          </div>
          <div className="font-bold text-sm leading-relaxed">
            {typeof product.capacitySpecs === "object" ? (
              <div className="flex flex-col gap-3">
                {Object.entries(product.capacitySpecs).map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0"
                  >
                    <span className="text-brand-dark/60 text-[10px] uppercase font-bold tracking-wider">
                      {key}
                    </span>
                    <span className="text-brand-dark text-sm font-black text-right">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-brand-dark">
                {product.capacitySpecs || "Industrial grade specifications."}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function SingleProductPage({ params }) {
  const { productName: rawParam, productId } = await params;
  const routeSlug = slugifyProductName(decodeURIComponent(rawParam));

  let product = null;
  let variations = [];
  let relatedCollections = [];
  let error = null;

  try {
    product = await getProductById(productId);

    if (product) {
      const canonicalSlug = product.slug || routeSlug;

      // Ensure URL slug matches the product's canonical collection slug
      if (canonicalSlug && routeSlug !== canonicalSlug) {
        permanentRedirect(getProductVariationPath(canonicalSlug, product.id));
      }

      try {
        variations = await getProductVariations(canonicalSlug);
      } catch (variationErr) {
        console.error(
          "Error fetching product variations for pricing schema:",
          variationErr,
        );
      }

      if (variations.length === 0) {
        variations = [product];
      }

      // Compute pricing bounds using pricing engine
      let minPrice = Infinity;
      let maxPrice = -Infinity;

      variations.forEach((v) => {
        const vQuantities =
          v.useTieredPricing &&
          v.tieredPrices &&
          Object.keys(v.tieredPrices).length > 0
            ? Object.keys(v.tieredPrices).map(Number)
            : [50, 100, 500, 1000];
        vQuantities.forEach((qty) => {
          const price = calculateTieredPrice(
            qty,
            v.price,
            v.useTieredPricing,
            v.tieredPrices,
          );
          if (price < minPrice) minPrice = price;
          if (price > maxPrice) maxPrice = price;
        });
      });

      product.variationsCount = variations.length;
      product.minPrice =
        minPrice === Infinity ? parseFloat(product.price) || 0 : minPrice;
      product.maxPrice =
        maxPrice === -Infinity ? parseFloat(product.price) || 0 : maxPrice;

      try {
        relatedCollections = await getRelatedCollections(
          product.category,
          canonicalSlug,
          4,
        );
      } catch (relErr) {
        console.error("Error fetching related collections:", relErr);
      }
    }
  } catch (err) {
    // Re-throw Next.js redirect/notFound control-flow errors
    if (err?.digest?.startsWith("NEXT_")) throw err;
    console.error("Error fetching product detail:", err);
    error = "Unable to load product details. Please try again later.";
  }

  if (!product && !error) {
    notFound();
  }

  const productName = product?.name || decodeURIComponent(rawParam).trim();
  const collectionSlug = product?.slug || routeSlug;
  const collectionPath = getProductCollectionPath(collectionSlug);

  if (error) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center p-8">
        <div className="max-w-md w-full bg-white p-12 rounded-[3rem] shadow-2xl border border-gray-100 text-center animate-fade-in">
          <div className="w-20 h-20 bg-brand-orange/10 text-brand-orange rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle size={40} />
          </div>
          <h2 className="text-2xl font-black text-brand-dark mb-4 uppercase tracking-tight">
            Error Loading Product
          </h2>
          <p className="text-gray-500 mb-8">{error}</p>
          <Link
            href={collectionPath}
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand-dark text-white rounded-2xl font-bold transition-all hover:bg-brand-orange shadow-xl hover:scale-[1.02]"
          >
            <ArrowLeft size={18} />
            Back to Variations
          </Link>
        </div>
      </div>
    );
  }

  const allImages = [product.mainImage, ...(product.extraImages || [])]
    .filter(Boolean)
    .map((img) => getOptimizedImageUrl(img));

  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    ...(product.category
      ? [
          {
            label: product.category,
            href: `/shop?category=${encodeURIComponent(product.category)}`,
          },
        ]
      : []),
    { label: productName, href: collectionPath },
    { label: `${product.size} CM` },
  ];

  const unitPrice = calculateTieredPrice(
    1000,
    product.price,
    product.useTieredPricing,
    product.tieredPrices,
  );
  const variationSchema = buildProductVariationSchema({
    product,
    name: productName,
    slug: collectionSlug,
    unitPrice: unitPrice || product.price,
    images: [product.mainImage, ...(product.extraImages || [])],
  });

  return (
    <div className="min-h-screen bg-brand-bg py-16 px-4 sm:px-6 lg:px-8 pt-32">
      <JsonLd id="mf-product-variation-schema" data={variationSchema} />
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Breadcrumbs & Back Navigation */}
        <div className="space-y-6 animate-fade-in">
          <Breadcrumbs items={breadcrumbItems} />

          <div>
            <Link
              href={collectionPath}
              className="group inline-flex items-center gap-3 text-brand-dark hover:text-brand-orange transition-all font-bold text-xs uppercase tracking-widest bg-white px-5 py-2.5 rounded-xl border border-gray-100 shadow-sm"
            >
              <ArrowLeft
                size={16}
                className="group-hover:-translate-x-1 transition-transform"
              />
              Back to {productName} Sizes
            </Link>
          </div>
        </div>

        {/* 2-Column Responsive Layout without CSS Grid Auto-Row gaps */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 animate-fade-in items-start">
          {/* Column 1 (Left on desktop): Image Gallery + Desktop Specs */}
          <div className="space-y-12">
            <ProductImageGallery images={allImages} productName={productName} />

            {/* Desktop-only Specs (displays right below images, no gap) */}
            <div className="hidden lg:block pt-8 border-t border-gray-100">
              <TechnicalSpecs product={product} />
            </div>
          </div>

          {/* Column 2 (Right on desktop): Product Details & Pricing + Mobile Specs */}
          <div className="space-y-10">
            <div className="space-y-4 text-left">
              <div className="flex flex-wrap items-center gap-3">
                {product.category && (
                  <Link
                    href={`/shop?category=${encodeURIComponent(product.category)}`}
                    className="bg-brand-orange/10 text-brand-orange border border-brand-orange/20 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] hover:bg-brand-orange hover:text-white transition-colors"
                  >
                    {product.category}
                  </Link>
                )}
                <span className="text-brand-dark/60 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                  <ShieldCheck size={12} className="text-brand-success" />{" "}
                  Verified Quality
                </span>
              </div>
              <h1 className="text-3xl md:text-3xl font-black text-brand-dark tracking-tight leading-tight uppercase">
                {product.size} CM - {productName}
              </h1>
            </div>

            {/* Dynamic Pricing & Quantity Section */}
            <ProductPricingSection
              id={product.id}
              name={productName}
              size={product.size}
              mainImage={product.mainImage}
              basePrice={product.price}
              useTieredPricing={product.useTieredPricing}
              tieredPrices={product.tieredPrices}
              printingPrice={product.printingPrice}
              inStock={product.inStock}
              technicalSpecs={product.technicalSpecs}
            />

            {/* Sibling Size Switcher & Comparison Pill (placed below pricing section) */}
            {variations.length > 1 && (
              <div className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm space-y-3 text-left">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-brand-dark/50">
                    <Ruler size={12} className="text-brand-orange" />
                    Available Sizes ({variations.length})
                  </span>
                  <CompareSizesButton
                    href={collectionPath}
                    slug={collectionSlug}
                    className="text-[10px] font-black uppercase tracking-widest text-brand-orange hover:text-brand-dark transition-colors"
                  >
                    Compare All
                  </CompareSizesButton>
                </div>
                <div className="flex flex-wrap gap-2">
                  {variations.map((v) => {
                    const isCurrent = v.id === product.id;
                    return (
                      <Link
                        key={v.id}
                        href={getProductVariationPath(collectionSlug, v.id)}
                        aria-current={isCurrent ? "page" : undefined}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black tracking-wide transition-all border ${
                          isCurrent
                            ? "bg-brand-dark text-white border-brand-dark shadow-sm"
                            : v.inStock
                              ? "bg-brand-section/60 text-brand-dark border-gray-200 hover:border-brand-orange hover:text-brand-orange"
                              : "bg-gray-50 text-gray-400 border-gray-100"
                        }`}
                      >
                        {v.size} CM
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Specifications Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm text-left">
                <span className="block text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">
                  Item ID
                </span>
                <span className="text-brand-dark font-bold text-sm">
                  #{product.id.slice(-8)}
                </span>
              </div>
              <div className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm text-left">
                <span className="block text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">
                  Stock Status
                </span>
                <span
                  className={`font-bold text-sm ${product.inStock ? "text-brand-success" : "text-brand-orange"}`}
                >
                  {product.inStock ? "Available" : "Restocking Soon"}
                </span>
              </div>
            </div>

            <div className="block lg:hidden pt-8 border-t border-gray-100">
              <TechnicalSpecs product={product} />
            </div>
          </div>
        </div>

        {/* Technical Features Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-16 border-t border-gray-200">
          {[
            {
              icon: ShieldCheck,
              title: "Premium Material",
              desc: "Crafted from eco-friendly, food-grade materials for maximum safety.",
              href: "/about",
              cta: "Our Quality Standards",
            },
            {
              icon: Printer,
              title: "Custom Print",
              desc: "High-precision Gravure and Screen printing available from 1,000 PCS MOQ.",
              href: "/printing",
              cta: "Explore Printing",
            },
            {
              icon: Truck,
              title: "Secure Logistics",
              desc: "Reinforced shipping packaging with DHL, UPS, and FedEx worldwide delivery.",
              href: "/contact",
              cta: "Request Bulk Quote",
            },
          ].map((feature, i) => (
            <div
              key={i}
              className="space-y-3 p-8 rounded-3xl bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
            >
              <div className="space-y-3">
                <feature.icon className="text-brand-orange w-10 h-10" />
                <h3 className="text-brand-dark font-black text-lg uppercase tracking-tight">
                  {feature.title}
                </h3>
                <p className="text-gray-500 text-sm leading-relaxed">
                  {feature.desc}
                </p>
              </div>
              <Link
                href={feature.href}
                className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-brand-orange hover:text-brand-dark transition-colors pt-3"
              >
                {feature.cta}
                <ArrowRight size={13} />
              </Link>
            </div>
          ))}
        </div>

        {/* Related Packaging Collections */}
        {relatedCollections.length > 0 && (
          <section
            aria-labelledby="variation-related-heading"
            className="space-y-8 pt-8 border-t border-gray-200"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-orange">
                  Explore Similar Packaging
                </span>
                <h2
                  id="variation-related-heading"
                  className="text-2xl md:text-3xl font-black text-brand-dark tracking-tight uppercase mt-1"
                >
                  Related Packaging Collections
                </h2>
              </div>
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-brand-dark/60 hover:text-brand-orange transition-colors"
              >
                View All Categories
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedCollections.map((rel) => {
                const relImg = getOptimizedImageUrl(
                  rel.genImage ||
                    rel.mainImage ||
                    "/carousel/brown-kraft-flat-bottom.webp",
                );
                return (
                  <Link
                    key={rel.slug}
                    href={getProductCollectionPath(rel.slug)}
                    className="group bg-white rounded-3xl overflow-hidden border border-gray-100 hover:border-brand-orange/30 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col"
                  >
                    <div className="relative h-44 bg-brand-section overflow-hidden">
                      <Image
                        src={relImg}
                        alt={`${rel.displayName} wholesale flexible packaging`}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-5 flex flex-col grow justify-between gap-3">
                      <div>
                        {rel.category && (
                          <span className="text-[10px] font-black uppercase tracking-widest text-brand-orange block mb-1">
                            {rel.category}
                          </span>
                        )}
                        <h3 className="font-bold text-brand-dark group-hover:text-brand-orange transition-colors leading-snug">
                          {rel.displayName}
                        </h3>
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold text-brand-dark/50 pt-3 border-t border-gray-50">
                        <span>{rel.variations.length} Sizes</span>
                        <span className="text-brand-orange inline-flex items-center gap-1">
                          Explore <ChevronRight size={14} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
