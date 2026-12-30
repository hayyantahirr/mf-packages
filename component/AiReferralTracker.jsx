"use client";

import { useEffect } from "react";
import { trackAiReferral } from "@/config/utils/analytics";

const AI_REFERRER_PATTERNS = [
  { name: "chatgpt", match: /(^|\.)(chatgpt\.com|chat\.openai\.com)$/i },
  { name: "perplexity", match: /(^|\.)perplexity\.ai$/i },
  { name: "claude", match: /(^|\.)claude\.ai$/i },
  { name: "gemini", match: /(^|\.)gemini\.google\.com$/i },
  { name: "copilot", match: /(^|\.)copilot\.microsoft\.com$/i },
  { name: "you", match: /(^|\.)you\.com$/i },
  { name: "phind", match: /(^|\.)phind\.com$/i },
];

const SESSION_FLAG = "mf-ai-referral-tracked";

/**
 * Lightweight client tracker that detects incoming referral traffic from major
 * AI search/answer engines once per session and logs `ai_referral_visit` to GA4.
 */
export default function AiReferralTracker() {
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG)) return;
      if (!document.referrer) return;

      const refUrl = new URL(document.referrer);
      const hostname = refUrl.hostname.toLowerCase();
      const matched = AI_REFERRER_PATTERNS.find((p) => p.match.test(hostname));

      if (matched) {
        window.sessionStorage.setItem(SESSION_FLAG, matched.name);
        trackAiReferral({
          source: matched.name,
          referrer: hostname,
          landingPath: window.location.pathname,
        });
      }
    } catch {
      // Ignore malformed referrers or restricted sessionStorage
    }
  }, []);

  return null;
}
