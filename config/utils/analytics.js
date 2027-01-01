"use client";

import { sendGAEvent } from "@next/third-parties/google";

/**
 * Safely dispatches a GA4 custom or recommended event without throwing
 * if ad-blockers are active or if called outside the browser.
 */
export function trackGAEvent(eventName, params = {}) {
  if (typeof window === "undefined") return;
  try {
    sendGAEvent("event", eventName, params);
  } catch (err) {
    // Ignore client-side tracking errors (e.g., ad blockers)
  }
}

export function trackAddToCart({ id, name, size, quantity, unitPrice, currency }) {
  trackGAEvent("add_to_cart", {
    currency,
    value: Number(((unitPrice || 0) * (quantity || 1)).toFixed(2)),
    items: [
      {
        item_id: id,
        item_name: name,
        item_variant: size || "Standard",
        price: Number((unitPrice || 0).toFixed(2)),
        quantity,
      },
    ],
  });
}

export function trackBeginCheckout({ items = [], totalValue = 0, currency }) {
  trackGAEvent("begin_checkout", {
    currency,
    value: Number((totalValue || 0).toFixed(2)),
    items: items.map((item) => ({
      item_id: item.id || item.cartEntryId,
      item_name: item.name,
      item_variant: item.size || "Standard",
      quantity: item.quantity,
    })),
  });
}

export function trackPurchase({
  transactionId,
  items = [],
  totalValue = 0,
  shipping = 0,
  currency,
}) {
  trackGAEvent("purchase", {
    transaction_id: transactionId,
    currency,
    value: Number((totalValue || 0).toFixed(2)),
    shipping: Number((shipping || 0).toFixed(2)),
    items: items.map((item) => ({
      item_id: item.id,
      item_name: item.name,
      item_variant: item.size || "Standard",
      quantity: item.quantity,
    })),
  });
}

export function trackGenerateLead({ subject = "Quote Request" } = {}) {
  trackGAEvent("generate_lead", {
    lead_source: "contact_form",
    subject,
  });
}

export function trackAiReferral({ source, referrer, landingPath } = {}) {
  trackGAEvent("ai_referral_visit", {
    ai_source: source || "unknown",
    referrer_host: referrer || "",
    landing_path: landingPath || "/",
  });
}
