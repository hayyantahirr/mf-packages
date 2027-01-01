import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  getProductVariations,
  getRelatedCollections,
} from "@/api/products";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Package,
  ChevronRight,
  Ruler,
} from "lucide-react";
import { notFound } from "next/navigation";
import { calculateTieredPrice } from "@/config/utils/pricing";
import { getOptimizedImageUrl } from "@/config/utils/imageUtils";
import {
  getProductCollectionPath,
  getProductVariationPath,
  slugifyProductName,
} from "@/config/utils/slugify";
import Breadcrumbs from "@/component/Breadcrumbs";
import JsonLd from "@/component/JsonLd";
import { buildProductCollectionSchema } from "@/config/utils/schema";
import SizeComparisonTable from "@/component/shop/SizeComparisonTable";
import CompareSizesButton from "@/component/shop/CompareSizesButton";

export async function generateMetadata({ params }) {
  const { productName: rawParam } = await params;
  const decodedParam = decodeURIComponent(rawParam);
  const slug = slugifyProductName(decodedParam);

  let displayName = decodedParam.replace(/-/g, " ");
  let variationCount = 0;
  let ogImage = "/home_banner.webp";
  let summaryDesc = "";

  try {
    const variations = await getProductVariations(decodedParam);
    if (variations.length > 0) {
      const main =
        variations.find((v) => v.genImage && v.genDescription) ||
        variations.find((v) => v.genImage) ||
        variations.find((v) => v.mainImage) ||
        variations[0];
      displayName = main.name || variations[0].name;
      variationCount = variations.length;
      const rawImg = main.genImage || main.mainImage;
      if (rawImg) {
        ogImage = getOptimizedImageUrl(rawImg, { width: 1200 });
      }
      if (main.genDescription) {
        summaryDesc = main.genDescription.trim();
      }
    }
  } catch (err) {
    console.error("Error generating collection metadata:", err);
  }

  // Keep titles crisp and query-first (template appends " | MF Packages")
  const title =
    displayName.length > 36
      ? `${displayName} — Wholesale`
      : `${displayName} — Wholesale & Custom Print`;

  const description =
    variationCount > 0
      ? `Order ${displayName} in ${variationCount} wholesale ${variationCount === 1 ? "size" : "sizes"} with tiered pricing & custom logo printing from 1,000 PCS MOQ. No cylinder charges, global shipping.`
      : summaryDesc ||
        `Explore wholesale sizes and custom printing options for ${displayName} from MF Packages.`;

  const fullTitle = `${title} | MF Packages`;

  return {
    title,
    description,
    alternates: {
      canonical: `/shop/${slug}`,
    },
    openGraph: {
      type: "website",
      url: `https://mfpackages.com/shop/${slug}`,
      title: fullTitle,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${displayName} wholesale flexible packaging by MF Packages`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage],
    },
  };
}

export default async function ProductVariationsPage({ params }) {
  const { productName: rawParam } = await params;
  const decodedParam = decodeURIComponent(rawParam);
  const slug = slugifyProductName(decodedParam);

  let sortedVariations = [];
  let error = null;

  try {
    sortedVariations = await getProductVariations(decodedParam);
  } catch (err) {
    console.error("Error fetching variations:", err);
    error = "Unable to load product variations. Please try again later.";
  }

  if (sortedVariations.length === 0 && !error) {
    notFound();
  }

  // Find the most suitable "main" product data from available variations
  const mainProduct =
    sortedVariations.find((v) => v.genImage && v.genDescription) ||
    sortedVariations.find((v) => v.genImage) ||
    sortedVariations.find((v) => v.genDescription) ||
    sortedVariations[0] ||
    {};

  const productName = mainProduct.name || decodedParam;

  let relatedCollections = [];
  try {
    relatedCollections = await getRelatedCollections(
      mainProduct.category,
      slug,
      4,
    );
  } catch (err) {
    console.error("Error fetching related collections:", err);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <div className="max-w-md w-full bg-white p-12 rounded-[3rem] shadow-xl border border-slate-100 text-center animate-fade-in">
          <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle size={40} />
          </div>
          <h2 className="text-2xl font-black text-[#1D2D44] mb-4">
            Error Loading Variations
          </h2>
          <p className="text-slate-500 mb-8">{error}</p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-8 py-4 bg-[#1D2D44] text-white rounded-2xl font-bold transition-all hover:bg-[#D00000] hover:scale-[1.02] shadow-xl shadow-red-100"
          >
            <ArrowLeft size={18} />
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    ...(mainProduct.category
      ? [
          {
            label: mainProduct.category,
            href: `/shop?category=${encodeURIComponent(mainProduct.category)}`,
          },
        ]
      : []),
    { label: productName },
  ];

  // Null-safe pricing bounds across all size variations for AggregateOffer JSON-LD
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const v of sortedVariations) {
    const qtyList =
      v.useTieredPricing &&
      v.tieredPrices &&
      Object.keys(v.tieredPrices).length > 0
        ? Object.keys(v.tieredPrices).map(Number)
        : [50, 100, 500, 1000];
    for (const qty of qtyList) {
      const p = Number(
        calculateTieredPrice(qty, v.price, v.useTieredPricing, v.tieredPrices),
      );
      if (Number.isFinite(p) && p > 0) {
        if (p < minPrice) minPrice = p;
        if (p > maxPrice) maxPrice = p;
      }
    }
  }

  const productSchema = buildProductCollectionSchema({
    name: productName,
    slug,
    description: mainProduct.genDescription,
    category: mainProduct.category,
    images: [
      mainProduct.genImage,
      mainProduct.mainImage,
      ...sortedVariations.map((v) => v.mainImage),
    ],
    minPrice: Number.isFinite(minPrice) ? minPrice : null,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : null,
    offerCount: sortedVariations.length,
    hasInStock: sortedVariations.some((v) => Boolean(v.inStock)),
  });

  return (
    <div className="min-h-screen bg-brand-bg py-16 px-4 sm:px-6 lg:px-8 pt-32">
      <JsonLd id="mf-product-collection-schema" data={productSchema} />
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Navigation & Header Section */}
        <div className="space-y-8 animate-fade-in">
          <Breadcrumbs items={breadcrumbItems} />

          <div>
            <Link
              href={
                mainProduct.category
                  ? `/shop?category=${encodeURIComponent(mainProduct.category)}`
                  : "/shop"
              }
              className="group inline-flex items-center gap-3 text-brand-dark hover:text-brand-orange transition-all font-bold text-xs uppercase tracking-widest bg-white px-5 py-2.5 rounded-xl border border-gray-100 shadow-sm"
            >
              <ArrowLeft
                size={16}
                className="group-hover:-translate-x-1 transition-transform"
              />
              {mainProduct.category
                ? `Back to ${mainProduct.category}`
                : "Back to All Collections"}
            </Link>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-12 pb-12 border-b border-gray-200">
            <div className="space-y-6 max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                {mainProduct.category && (
                  <Link
                    href={`/shop?category=${encodeURIComponent(mainProduct.category)}`}
                    className="bg-brand-orange/10 text-brand-orange border border-brand-orange/20 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] hover:bg-brand-orange hover:text-white transition-colors"
                  >
                    {mainProduct.category}
                  </Link>
                )}
                <div className="flex items-center gap-2 bg-white px-4 py-1.5 rounded-full border border-gray-100 shadow-sm">
                  <Package size={14} className="text-brand-orange" />
                  <span className="text-brand-dark/60 text-[10px] font-black uppercase tracking-widest">
                    {sortedVariations.length}{" "}
                    {sortedVariations.length === 1 ? "Size" : "Sizes"} Available
                  </span>
                </div>
              </div>
              <h1 className="text-2xl md:text-4xl font-black text-brand-dark tracking-tight leading-tight uppercase">
                {productName}
              </h1>
              {mainProduct.genDescription && (
                <p className="text-brand-dark/80 text-base font-medium leading-relaxed border-l-4 border-brand-orange pl-6 max-w-2xl italic">
                  {mainProduct.genDescription}
                </p>
              )}
            </div>

            {mainProduct.genImage && (
              <div className="relative hidden md:block w-full md:w-90 h-fit rounded-4xl overflow-hidden shadow-2xl group/main shrink-0">
                <Image
                  src={getOptimizedImageUrl(mainProduct.genImage, { width: 800 })}
                  alt={`${productName} wholesale custom printed flexible packaging`}
                  width={400}
                  height={400}
                  priority
                  fetchPriority="high"
                  className="w-full h-auto object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-brand-dark/10 to-transparent pointer-events-none"></div>
              </div>
            )}
          </div>
        </div>

        {/* Variations Listing - Vertical Grid */}
        <section aria-labelledby="available-sizes-heading" className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2
              id="available-sizes-heading"
              className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight"
            >
              Choose Your Size
            </h2>
            <div className="flex items-center gap-4">
              <CompareSizesButton
                inPage
                slug={slug}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-orange/10 border border-brand-orange/20 text-brand-orange hover:bg-brand-orange hover:text-white text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer"
              >
                <Ruler size={12} />
                Compare All Sizes
              </CompareSizesButton>
              <span className="hidden sm:inline text-xs font-bold text-brand-dark/50 uppercase tracking-widest">
                Sorted Smallest to Largest
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10">
            {sortedVariations.map((v, idx) => {
              const productLink = getProductVariationPath(slug, v.id);
              const CardWrapper = v.inStock ? Link : "div";

              return (
                <CardWrapper
                  key={v.id}
                  href={v.inStock ? productLink : undefined}
                  className={`group flex flex-col bg-white rounded-[2.5rem] overflow-hidden border border-gray-100 hover:border-brand-orange/30 shadow-sm hover:shadow-2xl transition-all duration-500 ${
                    v.inStock
                      ? "hover:-translate-y-2 cursor-pointer"
                      : "opacity-75"
                  } animate-fade-in`}
                  style={{ animationDelay: `${idx * 60}ms` }}
                >
                  {/* Product Visual */}
                  <div className="relative aspect-square overflow-hidden bg-brand-section">
                    <Image
                      src={getOptimizedImageUrl(
                        v.mainImage ||
                          mainProduct.mainImage ||
                          "/carousel/brown-kraft-flat-bottom.webp",
                      )}
                      alt={`${productName} ${v.size} CM wholesale packaging pouch`}
                      fill
                      className="object-cover transition-transform duration-1000"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-brand-dark/20 to-transparent"></div>
                  </div>

                  {/* Product Info */}
                  <div className="p-8 flex flex-col grow space-y-6">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-brand-orange font-black text-[10px] uppercase tracking-[0.2em]">
                          <Package size={12} />
                          {v.category}
                        </div>
                        {v.inStock ? (
                          <span className="text-brand-success text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                            <CheckCircle2 size={12} /> In Stock
                          </span>
                        ) : (
                          <span className="text-gray-400 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                            <XCircle size={12} /> Out of Stock
                          </span>
                        )}
                      </div>
                      <h3 className="text-2xl text-brand-dark tracking-tight group-hover:text-brand-orange transition-colors">
                        <div className="font-black">{v.size} CM</div>
                        {productName}
                      </h3>
                    </div>

                    <div className="pt-6 border-t border-gray-50 flex items-center justify-between mt-auto">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                          Price / Piece (1,000+ pcs)
                        </span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-xs font-black text-gray-400">
                            Rs.
                          </span>
                          <span className="text-3xl font-black text-brand-dark tracking-tighter">
                            {calculateTieredPrice(
                              1000,
                              v.price,
                              v.useTieredPricing,
                              v.tieredPrices,
                            ) || "---"}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`p-4 rounded-2xl transition-all duration-300 ${
                          v.inStock
                            ? "bg-brand-orange text-white group-hover:bg-[#ef6d59] shadow-lg shadow-brand-orange/20"
                            : "bg-gray-100 text-gray-300"
                        }`}
                      >
                        <ChevronRight size={20} />
                      </div>
                    </div>
                  </div>
                </CardWrapper>
              );
            })}
          </div>
        </section>

        {/* Answer-First Product Specifications & Buying Summary (AEO / GEO) */}
        <section
          aria-labelledby="quick-specs-heading"
          className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm p-8 md:p-10 space-y-6"
        >
          <div className="space-y-2 border-b border-gray-100 pb-5">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-orange">
              Wholesale Summary
            </span>
            <h2
              id="quick-specs-heading"
              className="text-xl md:text-2xl font-black text-brand-dark uppercase tracking-tight"
            >
              {productName} — Key Specifications &amp; Ordering Facts
            </h2>
            <p className="text-sm text-brand-dark/75 leading-relaxed max-w-4xl">
              {productName} is available from MF Packages in{" "}
              <strong>
                {sortedVariations.length}{" "}
                {sortedVariations.length === 1 ? "size" : "sizes"}
              </strong>
              {sortedVariations[0]?.size &&
              sortedVariations[sortedVariations.length - 1]?.size &&
              sortedVariations.length > 1
                ? ` (${sortedVariations[0].size} CM to ${sortedVariations[sortedVariations.length - 1].size} CM)`
                : sortedVariations[0]?.size
                  ? ` (${sortedVariations[0].size} CM)`
                  : ""}
              {Number.isFinite(minPrice) && Number.isFinite(maxPrice)
                ? `, priced from Rs. ${minPrice}${maxPrice > minPrice ? ` to Rs. ${maxPrice}` : ""} per piece`
                : ""}
              . Stock plain pouches start at <strong>50 PCS MOQ</strong>{" "}
              (dispatched in 2–3 working days), while custom logo printing starts
              at <strong>1,000 PCS MOQ</strong> with{" "}
              <strong>no cylinder charges</strong> on stock sizes and express
              worldwide delivery via DHL, UPS, and FedEx.
            </p>
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="p-4 rounded-2xl bg-brand-section/50 border border-gray-100">
              <dt className="text-[10px] font-black uppercase tracking-widest text-brand-dark/50 mb-1">
                Category
              </dt>
              <dd className="font-bold text-brand-dark">
                {mainProduct.category || "Flexible Packaging"}
              </dd>
            </div>
            <div className="p-4 rounded-2xl bg-brand-section/50 border border-gray-100">
              <dt className="text-[10px] font-black uppercase tracking-widest text-brand-dark/50 mb-1">
                In-Stock MOQ
              </dt>
              <dd className="font-bold text-brand-dark">
                50 PCS (2–3 day dispatch)
              </dd>
            </div>
            <div className="p-4 rounded-2xl bg-brand-section/50 border border-gray-100">
              <dt className="text-[10px] font-black uppercase tracking-widest text-brand-dark/50 mb-1">
                Custom Print MOQ
              </dt>
              <dd className="font-bold text-brand-orange">
                1,000 PCS · No Cylinder Fee
              </dd>
            </div>
            <div className="p-4 rounded-2xl bg-brand-section/50 border border-gray-100">
              <dt className="text-[10px] font-black uppercase tracking-widest text-brand-dark/50 mb-1">
                Certifications
              </dt>
              <dd className="font-bold text-brand-dark">
                ISO 9001 · FDA · FSC Safe
              </dd>
            </div>
          </dl>
        </section>

        {/* Sizes & Wholesale Pricing Matrix Component */}
        <SizeComparisonTable
          productName={productName}
          slug={slug}
          variations={sortedVariations}
        />

        {/* Related Packaging Solutions (Spoke-to-Spoke Internal Linking) */}
        {relatedCollections.length > 0 && (
          <section
            aria-labelledby="related-collections-heading"
            className="space-y-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-orange">
                  Explore More Packaging
                </span>
                <h2
                  id="related-collections-heading"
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
                    <div className="relative h-48 bg-brand-section overflow-hidden">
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

        {/* Bottom Banner */}
        <div className="bg-brand-dark rounded-[3rem] p-12 md:p-20 text-center space-y-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-brand-orange/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-[100px]"></div>
          <div className="relative z-10 space-y-6">
            <h2 className="text-3xl md:text-5xl font-black text-white tracking-tight uppercase leading-none">
              Custom <span className="text-brand-orange">Manufacturing?</span>
            </h2>
            <p className="text-white/70 max-w-2xl mx-auto font-medium text-lg leading-relaxed">
              Order custom-printed pouches starting from 1,000 PCS with{" "}
              <Link
                href="/printing/screen"
                className="text-brand-orange underline underline-offset-4 hover:text-white transition-colors"
              >
                Screen Printing
              </Link>{" "}
              or high-volume{" "}
              <Link
                href="/printing/gravure"
                className="text-brand-orange underline underline-offset-4 hover:text-white transition-colors"
              >
                Gravure Printing
              </Link>{" "}
              with no cylinder charges on stock sizes.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 pt-4">
              <Link
                href="/contact"
                className="px-10 py-5 bg-brand-orange text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-white hover:text-brand-dark transition-all duration-500 shadow-2xl"
              >
                Request Custom Quote
              </Link>
              <Link
                href="/printing"
                className="px-10 py-5 border-2 border-white/20 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-white/10 transition-all duration-500"
              >
                Explore Printing Services
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
