"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Printer,
  Ruler,
  XCircle,
} from "lucide-react";
import { calculateTieredPrice } from "@/config/utils/pricing";
import { getProductVariationPath } from "@/config/utils/slugify";

export const COMPARISON_SCROLL_KEY = "mf-scroll-to-comparison";

export default function SizeComparisonTable({
  productName,
  slug,
  variations = [],
}) {
  const sectionRef = useRef(null);

  useEffect(() => {
    try {
      const pendingSlug = window.sessionStorage.getItem(COMPARISON_SCROLL_KEY);
      if (pendingSlug && pendingSlug === slug) {
        window.sessionStorage.removeItem(COMPARISON_SCROLL_KEY);
        requestAnimationFrame(() => {
          sectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
      }
    } catch {
      // Ignore sessionStorage errors in restricted browsing modes
    }
  }, [slug]);

  if (!variations.length) return null;

  return (
    <section
      ref={sectionRef}
      id="size-comparison-table"
      aria-labelledby="size-matrix-heading"
      className="scroll-mt-28 bg-white rounded-[2.5rem] border border-gray-100 shadow-sm p-8 md:p-10 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-brand-orange text-[10px] font-black uppercase tracking-[0.2em]">
            <Ruler size={14} />
            Size & Wholesale Guide
          </div>
          <h2
            id="size-matrix-heading"
            className="text-2xl font-black text-brand-dark tracking-tight uppercase"
          >
            {productName} Size Comparison
          </h2>
        </div>
        <Link
          href="/printing"
          className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-brand-orange hover:text-brand-dark transition-colors"
        >
          <Printer size={14} />
          Custom Printing Options
          <ArrowRight size={14} />
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-widest text-brand-dark/50">
              <th className="py-3 pr-4">Dimensions (CM)</th>
              <th className="py-3 px-4">50 PCS Rate</th>
              <th className="py-3 px-4">1,000 PCS Wholesale</th>
              <th className="py-3 px-4">Availability</th>
              <th className="py-3 pl-4 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-sm">
            {variations.map((v) => {
              const rate50 = calculateTieredPrice(
                50,
                v.price,
                v.useTieredPricing,
                v.tieredPrices,
              );
              const rate1000 = calculateTieredPrice(
                1000,
                v.price,
                v.useTieredPricing,
                v.tieredPrices,
              );
              return (
                <tr
                  key={v.id}
                  className="hover:bg-brand-section/40 transition-colors"
                >
                  <td className="py-4 pr-4 font-black text-brand-dark">
                    {v.size} CM
                  </td>
                  <td className="py-4 px-4 font-semibold text-brand-dark/80">
                    Rs. {rate50 || "---"} / pc
                  </td>
                  <td className="py-4 px-4 font-bold text-brand-orange">
                    Rs. {rate1000 || "---"} / pc
                  </td>
                  <td className="py-4 px-4">
                    {v.inStock ? (
                      <span className="inline-flex items-center gap-1 text-brand-success text-xs font-bold">
                        <CheckCircle2 size={14} /> In Stock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-gray-400 text-xs font-bold">
                        <XCircle size={14} /> Out of Stock
                      </span>
                    )}
                  </td>
                  <td className="py-4 pl-4 text-right">
                    <Link
                      href={getProductVariationPath(slug, v.id)}
                      className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-wider text-brand-dark hover:text-brand-orange transition-colors"
                    >
                      View Specs <ChevronRight size={14} />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
