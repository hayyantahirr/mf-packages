import React from "react";
import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import JsonLd from "@/component/JsonLd";
import { buildBreadcrumbSchema } from "@/config/utils/schema";

/**
 * Semantic breadcrumb navigation component.
 * items: Array<{ label: string, href?: string }>
 * The first item can optionally omit href or link to "/".
 */
export default function Breadcrumbs({ items = [], dark = false }) {
  if (!items.length) return null;

  const linkColor = dark
    ? "text-white/60 hover:text-white"
    : "text-brand-dark/50 hover:text-brand-orange";
  const sepColor = dark ? "text-white/25" : "text-brand-dark/20";
  const currentColor = dark ? "text-brand-orange" : "text-brand-orange";

  const breadcrumbSchema = buildBreadcrumbSchema(items);

  return (
    <>
      <JsonLd data={breadcrumbSchema} />
      <nav aria-label="Breadcrumb" className="animate-fade-in">
      <ol className="flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-widest font-black">
        {items.map((item, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === items.length - 1;

          return (
            <li
              key={`${item.label}-${idx}`}
              className="inline-flex items-center gap-1.5"
              aria-current={isLast ? "page" : undefined}
            >
              {!isFirst && (
                <ChevronRight
                  size={12}
                  className={`${sepColor} shrink-0`}
                  aria-hidden="true"
                />
              )}

              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 transition-colors ${linkColor}`}
                >
                  {isFirst && <Home size={12} aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 truncate max-w-60 sm:max-w-md ${currentColor}`}
                >
                  {isFirst && <Home size={12} aria-hidden="true" />}
                  <span className="truncate">{item.label}</span>
                </span>
              )}
            </li>
          );
        })}
        </ol>
      </nav>
    </>
  );
}
