import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import SamplesGallery from "@/component/printing/SamplesGallery";
import samplesRegistry from "@/component/printing/samples-registry.json";
import { printingMethods } from "@/component/printing/PrintingMethodsSection";
import Breadcrumbs from "@/component/Breadcrumbs";
import JsonLd from "@/component/JsonLd";
import { buildPrintingServiceSchema } from "@/config/utils/schema";

const allSamples = [
  {
    image: "/hero-ai-images/coffe_pouch_mockup.webp",
    label: "Gravure — Coffee Pouch",
    method: "Gravure",
    desc: "8-color full-bleed photographic print",
  },
  {
    image: "/categories/coffee_pouch.webp",
    label: "Gravure — Specialty Coffee",
    method: "Gravure",
    desc: "Metallic ink + gradient design",
  },
  {
    image: "/hero-ai-images/pet-food-pouches-hero.webp",
    label: "Screen — Pet Food Bags",
    method: "Screen",
    desc: "Bold 3-color spot logo print",
  },
  {
    image: "/categories/kraft_paper_pouches.webp",
    label: "Screen — Kraft Pouches",
    method: "Screen",
    desc: "Single-color heritage branding",
  },
  {
    image: "/hero-ai-images/transparent-pouch-mockup.webp",
    label: "Offset — Transparent Pouch",
    method: "Offset",
    desc: "Pantone-matched brand identity",
  },
  {
    image: "/categories/flat_bottom_pouches.webp",
    label: "Offset — Flat Bottom Pouch",
    method: "Offset",
    desc: "Premium Pantone retail packaging",
  },
  {
    image: "/categories/plastic_pouch.webp",
    label: "Single Pass — Plastic Pouch",
    method: "Single Pass",
    desc: "Short-run full-color digital print",
  },
  {
    image: "/categories/retort_pouch.webp",
    label: "Single Pass — Retort Pouch",
    method: "Single Pass",
    desc: "Variable data digital inkjet print",
  },
];

const getStepEmoji = (methodId, idx) => {
  if (methodId === "gravure") {
    if (idx === 0) return "🔩"; // cylinder engraving
    if (idx === 1) return "🌀"; // high speed printing
    if (idx === 2) return "📦"; // finishing & QC
  }
  if (methodId === "screen") {
    if (idx === 0) return "📐"; // stencil setup
    if (idx === 1) return "🎨"; // screen printing
    if (idx === 2) return "🌡️"; // curing & sealing
  }
  if (methodId === "offset") {
    if (idx === 0) return "⚙️"; // metal plate
    if (idx === 1) return "🖋️"; // offset run
    if (idx === 2) return "📦"; // forming
  }
  if (methodId === "single-pass") {
    if (idx === 0) return "🖥️"; // image prep
    if (idx === 1) return "⚡"; // inkjet print
    if (idx === 2) return "📦"; // sealing
  }
  return "⏱️";
};

export async function generateMetadata({ params }) {
  const { method } = await params;
  const methodData = printingMethods.find((m) => m.id === method);
  if (!methodData) {
    return {
      title: "Custom Packaging Printing Samples",
      description:
        "View real production samples of our custom flexible packaging printing capabilities.",
    };
  }

  const registryKey = method === "screen" ? "screen_printing" : method;
  const folderImages = samplesRegistry[registryKey] || [];
  const sampleImage =
    folderImages[0] ||
    allSamples.find((s) => s.method === methodData.samplesKey)?.image ||
    "/printing-engineer.webp";

  const title = `${methodData.title} Samples — MOQ & Lead Time`;
  const description = `Explore real ${methodData.title} pouch samples from MF Packages. MOQ: ${methodData.minQty}, lead time: ${methodData.timeline}. Custom logo printing with worldwide delivery.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/printing/${encodeURIComponent(methodData.id)}`,
    },
    openGraph: {
      type: "website",
      url: `https://mfpackages.com/printing/${encodeURIComponent(methodData.id)}`,
      title: `${title} | MF Packages`,
      description,
      images: [
        {
          url: sampleImage,
          width: 1200,
          height: 630,
          alt: `${methodData.title} custom flexible packaging pouch sample by MF Packages`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | MF Packages`,
      description,
      images: [sampleImage],
    },
  };
}

export default async function SamplesPage({ params }) {
  const { method } = await params;
  const methodData = printingMethods.find((m) => m.id === method);
  if (!methodData) {
    notFound();
  }

  const registryKey = method === "screen" ? "screen_printing" : method;
  const folderImages = samplesRegistry[registryKey] || [];
  const images = folderImages.length > 0
    ? folderImages.map((src, idx) => ({
        src,
        label: `${methodData.title} Custom Pouch Sample ${idx + 1}`,
        desc: `Production-grade ${methodData.title.toLowerCase()} finish on flexible packaging`,
      }))
    : allSamples
        .filter((s) => s.method === methodData.samplesKey)
        .map((s) => ({
          src: s.image,
          label: s.label,
          desc: s.desc,
        }));

  const serviceSchema = buildPrintingServiceSchema({
    name: `${methodData.title} for Flexible Packaging`,
    description: `${methodData.description} Minimum order quantity: ${methodData.minQty}. Production timeline: ${methodData.timeline}.`,
    path: `/printing/${encodeURIComponent(methodData.id)}`,
    image: images[0]?.src || "/printing-engineer.webp",
  });

  return (
    <main className="min-h-screen bg-brand-bg text-brand-dark pt-32 pb-24 px-4 sm:px-6 lg:px-8">
      <JsonLd id="mf-printing-method-schema" data={serviceSchema} />
      <div className="max-w-7xl mx-auto animate-fade-in">
        {/* Breadcrumb */}
        <div className="mb-8">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Printing", href: "/printing" },
              { label: `${methodData.title} Samples` },
            ]}
          />
        </div>

        {/* Header Section */}
        <div className="mb-12">
          <Link
            href="/printing"
            className={`inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest ${methodData.accentColor} hover:text-brand-dark transition-colors mb-6`}
          >
            <ArrowLeft size={14} />
            Back to Printing Services
          </Link>

          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="text-4xl">{methodData.icon}</span>
                <h1 className="text-3xl sm:text-5xl font-black text-brand-dark tracking-tight uppercase leading-none">
                  {methodData.title} <span className={methodData.accentColor}>Samples</span>
                </h1>
              </div>
              <p className="text-brand-dark/60 text-sm sm:text-base font-medium max-w-3xl leading-relaxed mt-4">
                Experience the precision, color consistency, and detail quality of our {methodData.title} capabilities. Browse our physical gallery below. Click on any picture to experience the full view.
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic 2-Column Sidebar Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Gallery Area (2/3 width) */}
          <div className="lg:col-span-2 space-y-6">
            <SamplesGallery images={images} method={methodData} />
          </div>

          {/* Sidebar Detail Cards (1/3 width) */}
          <div className="space-y-6">
            {/* Specs Summary Card */}
            <div className="bg-white rounded-3xl border border-gray-200/65 p-6 sm:p-8 shadow-sm space-y-5">
              <h3 className="text-sm font-black text-brand-dark uppercase tracking-widest border-b border-gray-100 pb-4 mb-4 flex items-center gap-2">
                📋 Method Summary
              </h3>
              <div className="space-y-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-brand-dark/45 block mb-1">Minimum Order Qty</span>
                  <span className={`text-sm font-black ${methodData.accentColor}`}>{methodData.minQty}</span>
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-brand-dark/45 block mb-1">Production Lead Time</span>
                  <span className={`text-sm font-black ${methodData.accentColor}`}>{methodData.timeline}</span>
                </div>
              </div>
            </div>

            {/* Detailed Timeline Card */}
            <div className="bg-white rounded-3xl border border-gray-200/65 p-6 sm:p-8 shadow-sm">
              <h3 className="text-sm font-black text-brand-dark uppercase tracking-widest border-b border-gray-100 pb-4 mb-6 flex items-center gap-2">
                ⏳ Production Timeline
              </h3>
              <div className="relative pl-8 space-y-6">
                {/* Vertical timeline line */}
                <div className="absolute left-3.5 top-2.5 bottom-2.5 w-0.5 bg-gray-100" />

                {methodData.timelineBreakdown.map((step, idx) => (
                  <div key={idx} className="relative flex flex-col gap-1.5 animate-fade-in-fast">
                    {/* Circle Bullet with emoji */}
                    <div className="absolute -left-8 top-0.5 -translate-x-1/2 w-7 h-7 rounded-full bg-brand-section border border-gray-200 flex items-center justify-center text-xs shadow-xs select-none">
                      {getStepEmoji(methodData.id, idx)}
                    </div>

                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-1">
                      <span className="text-xs font-black text-brand-dark uppercase tracking-wider leading-none">
                        {step.label}
                      </span>
                      <span
                        className={`text-[9px] font-black uppercase tracking-widest ${methodData.accentColor} bg-brand-section px-2.5 py-0.5 rounded-md border ${methodData.borderColor} w-fit leading-none`}
                      >
                        {step.days}
                      </span>
                    </div>
                    <p className="text-[11px] text-brand-dark/50 font-medium leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {/* Other Printing Methods Cross-Links */}
            <div className="bg-white rounded-3xl border border-gray-200/65 p-6 sm:p-8 shadow-sm space-y-4">
              <h3 className="text-sm font-black text-brand-dark uppercase tracking-widest border-b border-gray-100 pb-4">
                Other Printing Methods
              </h3>
              <ul className="space-y-2.5">
                {printingMethods
                  .filter((m) => m.id !== methodData.id)
                  .map((other) => (
                    <li key={other.id}>
                      <Link
                        href={`/printing/${other.id}`}
                        className="flex items-center justify-between p-3 rounded-xl bg-brand-section/50 hover:bg-brand-orange/10 text-xs font-black text-brand-dark hover:text-brand-orange transition-colors"
                      >
                        <span>
                          {other.icon} {other.title}
                        </span>
                        <ChevronRight size={14} />
                      </Link>
                    </li>
                  ))}
              </ul>
              <Link
                href="/shop"
                className="mt-2 w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-brand-dark text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-brand-orange transition-colors"
              >
                Browse Packaging Catalog
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
