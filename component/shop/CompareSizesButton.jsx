"use client";

import React from "react";
import Link from "next/link";
import { COMPARISON_SCROLL_KEY } from "./SizeComparisonTable";

/**
 * Navigates to the collection page and smoothly scrolls straight to the
 * SizeComparisonTable without appending any #hash to the URL or browser history.
 * When `inPage` is true, scrolls directly on the current page.
 */
export default function CompareSizesButton({
  href,
  slug,
  inPage = false,
  className = "",
  children,
}) {
  if (inPage) {
    const handleInPageScroll = () => {
      const target = document.getElementById("size-comparison-table");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return (
      <button
        type="button"
        onClick={handleInPageScroll}
        className={className}
      >
        {children}
      </button>
    );
  }

  const handleCrossPageClick = () => {
    try {
      if (slug) {
        window.sessionStorage.setItem(COMPARISON_SCROLL_KEY, slug);
      }
    } catch {
      // Ignore sessionStorage errors in restricted browsing modes
    }
  };

  return (
    <Link href={href} onClick={handleCrossPageClick} className={className}>
      {children}
    </Link>
  );
}
