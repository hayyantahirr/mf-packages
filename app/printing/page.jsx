import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import PrintingMethodsSection from "@/component/printing/PrintingMethodsSection";
import Breadcrumbs from "@/component/Breadcrumbs";
import JsonLd from "@/component/JsonLd";
import {
  buildFaqSchema,
  buildPrintingServiceSchema,
} from "@/config/utils/schema";

export const metadata = {
  title: "Custom Pouch Printing — Gravure, Screen & Offset",
  description:
    "Custom logo printing on stand-up pouches, kraft bags & coffee packaging. Choose Gravure, Screen, Offset, or Single Pass printing starting from 500–1,000 PCS MOQ with no cylinder charges.",
  alternates: {
    canonical: "/printing",
  },
  openGraph: {
    type: "website",
    url: "https://mfpackages.com/printing",
    title: "Custom Pouch Printing — Gravure, Screen & Offset | MF Packages",
    description:
      "Explore Gravure, Screen, Offset, and Single Pass pouch printing with transparent MOQs, turnaround times, and real production samples.",
    images: [
      {
        url: "/printing-engineer.webp",
        width: 1200,
        height: 630,
        alt: "MF Packages custom Gravure and Screen pouch printing services",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Custom Pouch Printing — Gravure, Screen & Offset | MF Packages",
    description:
      "Custom logo printing on stand-up pouches and kraft bags starting from 1,000 PCS MOQ with no cylinder charges.",
    images: ["/printing-engineer.webp"],
  },
};

const PRINTING_COMPARISON_ROWS = [
  {
    id: "single-pass",
    method: "Single Pass Digital",
    moq: "500 PCS",
    leadTime: "5–10 business days",
    colors: "Full-color CMYK + variable data",
    setup: "No plates or cylinders",
    bestFor: "Short runs, product launches, seasonal proofs",
  },
  {
    id: "screen",
    method: "Screen Printing",
    moq: "1,000 PCS",
    leadTime: "10–15 business days",
    colors: "1–3 opaque spot & metallic inks",
    setup: "Mesh stencil (No cylinder charges)",
    bestFor: "Startups & bold logos on stock kraft/foil pouches",
  },
  {
    id: "offset",
    method: "Offset Printing",
    moq: "1,000 PCS",
    leadTime: "15–20 business days",
    colors: "Pantone-matched fine multi-element print",
    setup: "Metal plates",
    bestFor: "Mid-volume retail brands needing exact color matching",
  },
  {
    id: "gravure",
    method: "Gravure Printing",
    moq: "40,000–60,000 PCS",
    leadTime: "30–45 business days",
    colors: "Up to 10-color photographic gradients",
    setup: "Engraved copper/steel cylinders",
    bestFor: "Mass-market FMCG & lowest unit cost at high volume",
  },
];

const PRINTING_FAQS = [
  {
    question: "Which custom pouch printing method has the lowest minimum order quantity (MOQ)?",
    answer:
      "Single Pass digital printing offers the lowest MOQ starting at 500 pieces with a 5 to 10 business day turnaround and zero plate fees. For custom logo printing on stock kraft or barrier pouches, Screen Printing starts at 1,000 pieces per size.",
  },
  {
    question: "Are there cylinder charges for custom printed stand-up pouches?",
    answer:
      "No cylinder charges apply for Screen Printing, Offset Printing, or Single Pass digital runs on in-stock pouch sizes starting at 1,000 pieces. Engraved cylinders are only required for high-volume rotogravure orders of 40,000 to 60,000 pieces or more.",
  },
  {
    question: "How long does custom pouch printing and delivery take?",
    answer:
      "Production takes 5 to 10 business days for Single Pass digital, 10 to 15 business days for Screen Printing, 15 to 20 business days for Offset Printing, and 30 to 45 business days for Gravure Printing. Worldwide express courier shipping via DHL, UPS, or FedEx adds 8 to 10 working days.",
  },
  {
    question: "Are MF Packages custom printing inks food-safe?",
    answer:
      "Yes. MF Packages uses food-safe, solvent-free ink systems paired with FDA-compliant barrier films and FSC-certified Kraft paper substrates manufactured under ISO 9001 and ISO 14001 quality management standards.",
  },
];

export default function PrintingPage() {
  const serviceSchema = buildPrintingServiceSchema({
    name: "Custom Flexible Packaging Printing Services",
    description:
      "Gravure, Screen, Offset, and Single Pass custom logo printing on stand-up pouches, kraft paper bags, coffee bags, and barrier packaging starting from 500 to 1,000 PCS MOQ.",
    path: "/printing",
    image: "/printing-engineer.webp",
  });
  const printingFaqSchema = buildFaqSchema(PRINTING_FAQS);

  return (
    <main className="min-h-screen bg-brand-bg overflow-x-hidden">
      <JsonLd id="mf-printing-service-schema" data={serviceSchema} />
      <JsonLd id="mf-printing-faq-schema" data={printingFaqSchema} />
      {/* ── HERO ────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-24 md:pt-44 md:pb-32 overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 z-0">
          <Image
            src="/print-banner.svg"
            alt=""
            aria-hidden="true"
            fill
            priority
            fetchPriority="high"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-brand-dark/85" />
          {/* Grid pattern overlay */}
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: `linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)`,
              backgroundSize: "50px 50px",
            }}
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <div className="mb-8">
            <Breadcrumbs
              dark
              items={[
                { label: "Home", href: "/" },
                { label: "Printing" },
              ]}
            />
          </div>

          {/* Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-6">
            <div className="w-2 h-2 bg-brand-orange rounded-full animate-pulse" />
            <span className="text-white/80 text-xs font-black uppercase tracking-[0.2em]">
              Premium Printing Services
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-black text-white tracking-tight leading-[1.05] uppercase mb-6 max-w-4xl">
            Elevate Your Brand With{" "}
            <span className="text-transparent bg-clip-text bg-linear-to-r from-brand-orange to-red-400">
              High-End Printing
            </span>
          </h1>
          <p className="text-white/70 text-base sm:text-lg font-medium leading-relaxed max-w-2xl mb-10">
            We transform sustainable packaging into powerful branding assets
            with state-of-the-art printing capabilities. Flawless colors,
            eco-friendly finishes, and rapid turnaround — tailored for the
            global market.
          </p>

          <div className="flex flex-wrap gap-4">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2.5 px-8 py-4 bg-brand-orange text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-opacity-90 hover:-translate-y-0.5 transition-all duration-300 shadow-xl shadow-brand-orange/30"
            >
              Get A Free Quote
              <ArrowRight size={14} />
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2.5 px-8 py-4 bg-white/10 text-white border border-white/20 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-white/20 hover:-translate-y-0.5 transition-all duration-300 backdrop-blur-md"
            >
              Browse Products
            </Link>
          </div>
        </div>
      </section>

      {/* ── PRINTING METHODS ────────────────────────────────── */}
      <section className="py-20 md:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 backdrop-blur-sm border border-brand-dark/5 shadow-sm mb-6">
              <div className="w-2 h-2 bg-brand-orange rounded-full animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-dark">
                Our Printing Methods
              </span>
            </div>
            <h2 className="text-3xl md:text-5xl font-black text-brand-dark tracking-tight leading-tight mb-4">
              Four Methods,{" "}
              <span className="text-brand-orange">Infinite Possibilities</span>
            </h2>
            <p className="text-brand-dark/50 text-base md:text-lg font-medium max-w-xl mx-auto">
              From short-run digital proofs to million-piece gravure campaigns —
              choose the technology that fits your volume, design, and timeline.
            </p>
          </div>

          {/* Method Cards — interactive client component with "See Samples" modal */}
          <PrintingMethodsSection />
        </div>
      </section>

      {/* ── PRINTING METHODS COMPARISON TABLE (AEO / GEO Structured Comparison) ── */}
      <section
        aria-labelledby="printing-comparison-heading"
        className="py-12 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto bg-white rounded-[2.5rem] border border-gray-100 shadow-sm p-8 md:p-12 space-y-6">
          <div className="space-y-2 border-b border-gray-100 pb-6">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-orange">
              Side-by-Side Comparison
            </span>
            <h2
              id="printing-comparison-heading"
              className="text-2xl md:text-4xl font-black text-brand-dark tracking-tight"
            >
              Gravure vs. Screen vs. Offset vs. Single Pass Printing
            </h2>
            <p className="text-sm md:text-base text-brand-dark/65 max-w-3xl">
              Compare minimum order quantities, lead times, plate requirements, and ideal packaging applications before requesting a custom print quote.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-widest text-brand-dark/50">
                  <th className="py-3 pr-4">Method</th>
                  <th className="py-3 px-4">Minimum Order Qty</th>
                  <th className="py-3 px-4">Lead Time</th>
                  <th className="py-3 px-4">Color Capability</th>
                  <th className="py-3 px-4">Plate / Cylinder Setup</th>
                  <th className="py-3 pl-4">Best For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {PRINTING_COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-brand-section/40 transition-colors"
                  >
                    <td className="py-4 pr-4 font-black text-brand-dark whitespace-nowrap">
                      <Link
                        href={`/printing/${row.id}`}
                        className="hover:text-brand-orange transition-colors underline decoration-brand-orange/30 underline-offset-4"
                      >
                        {row.method}
                      </Link>
                    </td>
                    <td className="py-4 px-4 font-bold text-brand-orange whitespace-nowrap">
                      {row.moq}
                    </td>
                    <td className="py-4 px-4 font-semibold text-brand-dark/80 whitespace-nowrap">
                      {row.leadTime}
                    </td>
                    <td className="py-4 px-4 text-brand-dark/75">{row.colors}</td>
                    <td className="py-4 px-4 text-brand-dark/75">{row.setup}</td>
                    <td className="py-4 pl-4 text-brand-dark/75">{row.bestFor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── ANSWER-FIRST PRINTING FAQS ────────────────────────────────────────── */}
      <section
        aria-labelledby="printing-faq-heading"
        className="py-12 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-orange">
              Quick Answers
            </span>
            <h2
              id="printing-faq-heading"
              className="text-2xl md:text-4xl font-black text-brand-dark tracking-tight"
            >
              Custom Pouch Printing FAQs
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {PRINTING_FAQS.map((faq, idx) => (
              <article
                key={idx}
                className="bg-white rounded-3xl border border-gray-100 shadow-sm p-7 space-y-3"
              >
                <h3 className="text-base font-black text-brand-dark leading-snug">
                  {faq.question}
                </h3>
                <p className="text-sm text-brand-dark/70 leading-relaxed">
                  {faq.answer}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA BANNER ──────────────────────────────────────── */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-3xl overflow-hidden">
            <div className="absolute inset-0 bg-brand-dark" />
            <div className="absolute inset-0 bg-linear-to-br from-brand-orange/20 via-transparent to-brand-success/10" />
            <div
              className="absolute inset-0 opacity-[0.04]"
              style={{
                backgroundImage: `radial-gradient(circle, white 1px, transparent 1px)`,
                backgroundSize: "25px 25px",
              }}
            />
            <div className="relative z-10 p-10 md:p-16 flex flex-col md:flex-row items-center justify-between gap-8">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange mb-3">
                  Ready to Print?
                </div>
                <h3 className="text-3xl md:text-4xl font-black text-white leading-tight">
                  Get a Free Printing Quote
                  <br />
                  <span className="text-transparent bg-clip-text bg-linear-to-r from-brand-orange to-red-400">
                    Today.
                  </span>
                </h3>
                <p className="text-white/50 text-sm font-medium mt-3 max-w-md">
                  Share your artwork and requirements — our team will come back
                  with a tailored quote within 24 hours.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-brand-orange text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-opacity-90 hover:-translate-y-0.5 transition-all duration-300 shadow-xl shadow-brand-orange/30"
                >
                  Get Quote
                  <ArrowRight size={14} />
                </Link>
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-white/10 text-white border border-white/20 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-white/20 hover:-translate-y-0.5 transition-all duration-300 backdrop-blur-md"
                >
                  Browse Products
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
