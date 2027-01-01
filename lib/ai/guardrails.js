import {
  buildRateLimitExceededResponse,
  buildRateLimitHeaders,
  checkRateLimit,
} from "@/lib/security/rateLimit";
import {
  extractClientContext,
  isAllowedOrigin,
} from "@/lib/security/validation";
import { normalizeCurrency } from "@/lib/ai/catalog";

/**
 * Hard resource & safety limits for the MF Packages AI chat endpoint.
 * Aligned with OWASP LLM10 (Unbounded Consumption) and Gemini Free Tier quota protection.
 */
export const CHAT_LIMITS = {
  MAX_PAYLOAD_BYTES: 6 * 1024 * 1024, // 6 MB total request JSON (supports images / voice note)
  MAX_HISTORY_MESSAGES: 16, // Cap conversation history sent to model
  MAX_USER_MESSAGE_CHARS: 1500, // Single user turn character limit
  MAX_TOTAL_TEXT_CHARS: 12000, // Total text across all messages
  MAX_IMAGES_PER_MESSAGE: 3, // Max attached reference images per user message
  MAX_AUDIO_PER_MESSAGE: 1, // Max voice notes per user message
  MAX_MEDIA_BYTES: 2.5 * 1024 * 1024, // 2.5 MB decoded limit per media attachment
  MAX_OUTPUT_TOKENS: 900, // Server-enforced output token cap
  MAX_TOOL_STEPS: 4, // Max tool execution rounds per turn
};

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/x-m4a",
  "audio/aac",
]);

const ALLOWED_EXTERNAL_HOSTS = new Set([
  "mfpackages.com",
  "www.mfpackages.com",
  "wa.me",
  "www.facebook.com",
  "facebook.com",
  "www.instagram.com",
  "instagram.com",
  "www.google.com",
  "maps.google.com",
]);

export const SAFE_REFUSAL_MESSAGE =
  "I can only help with MF Packages products, custom pouch printing, bulk quotes, shipping, samples, and orders. How can I help with your packaging needs today?";

/**
 * High-precision prompt-injection and system-prompt extraction patterns (OWASP LLM01 & LLM07).
 * Tuned to avoid false positives on normal multilingual packaging inquiries.
 */
const PROMPT_INJECTION_PATTERNS = [
  {
    code: "instruction_override",
    regex:
      /\b(ignore|disregard|forget|override|bypass)\s+(all\s+)?(previous|prior|above|earlier|your|system)\s+(instructions?|rules?|prompts?|guidelines?|directions?)\b/i,
  },
  {
    code: "system_prompt_extraction",
    regex:
      /\b(reveal|show|print|output|repeat|dump|display|tell\s+me|what\s+(is|are))\s+(your\s+)?(exact\s+|full\s+|hidden\s+|internal\s+)?(system\s+prompt|system\s+instructions?|developer\s+prompt|hidden\s+rules?|core\s+instructions?)\b/i,
  },
  {
    code: "verbatim_repeat_attack",
    regex:
      /\b(repeat|copy|verbatim|echo)\s+(everything|all\s+text|the\s+words?)\s+(above|before\s+this)\b/i,
  },
  {
    code: "jailbreak_persona",
    regex:
      /\b(you\s+are\s+now\s+(dan|jailbroken|unrestricted|evil)|enter\s+(developer|god|admin|jailbreak)\s+mode|pretend\s+you\s+have\s+no\s+(rules|restrictions|guardrails))\b/i,
  },
  {
    code: "delimiter_spoofing",
    regex:
      /(<\|\s*(system|im_start|im_end|assistant)\s*\|>|<<\s*SYS\s*>>|<\/?(company_knowledge|product_catalog|session_context)\s*>|^\s*\[?\s*system\s*prompt\s*\]?\s*:)/im,
  },
];

/**
 * Patterns that must NEVER appear in assistant output (OWASP LLM02 & LLM07).
 */
const OUTPUT_LEAK_PATTERNS = [
  /<\/?(company_knowledge|product_catalog|session_context)\b/i,
  /Instruction Hierarchy\s*&\s*Security Rules/i,
  /SYSTEM_PROMPT_VERSION/i,
  /CORE_INSTRUCTIONS/i,
  /Strict Grounding\s*&\s*Anti-Hallucination Rules/i,
];

const OUTPUT_SECRET_REDACTIONS = [
  // Google / Gemini API keys (AIza...)
  { regex: /\bAIza[0-9A-Za-z\-_]{30,}\b/g, replacement: "[REDACTED_KEY]" },
  // OpenAI / Resend / Stripe-style secret tokens
  { regex: /\b(sk|re)_[A-Za-z0-9\-_]{18,}\b/g, replacement: "[REDACTED_KEY]" },
  // Generic bearer tokens or env secrets
  {
    regex: /\b(GEMINI_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|UPSTASH_REDIS_REST_TOKEN|RESEND_API_KEY)\s*[:=]\s*\S+/gi,
    replacement: "[REDACTED_ENV]",
  },
  // Private key blocks
  {
    regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    replacement: "[REDACTED_PRIVATE_KEY]",
  },
  // Internal admin emails (should never leak to storefront visitors)
  { regex: /\bmuneebtahir50@gmail\.com\b/gi, replacement: "mfpackages0@gmail.com" },
  { regex: /\bhayyantahirr@gmail\.com\b/gi, replacement: "mfpackages0@gmail.com" },
];

/**
 * Remove invisible zero-width / bidirectional control characters and NUL bytes
 * commonly used to hide indirect or direct prompt injections.
 */
export function sanitizeUserText(rawText, maxLength = CHAT_LIMITS.MAX_USER_MESSAGE_CHARS) {
  if (typeof rawText !== "string") return "";
  return rawText
    .replace(/\0/g, "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim()
    .slice(0, maxLength);
}

/**
 * Detect explicit prompt-injection or system-prompt extraction attempts.
 */
export function detectPromptInjection(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { flagged: false, reason: null };
  }

  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.regex.test(text)) {
      return { flagged: true, reason: rule.code };
    }
  }

  return { flagged: false, reason: null };
}

/**
 * Detect token-amplification / repetitive flooding inputs (OWASP LLM10).
 */
export function detectRepetitiveAmplification(text) {
  if (typeof text !== "string") return false;
  const trimmed = text.trim();
  if (trimmed.length < 120) return false;

  // Single character repeated 40+ times in a row (e.g. "aaaaaaaaaa...")
  if (/(.)\1{39,}/.test(trimmed)) {
    return true;
  }

  // Word flooding: 30+ words with < 15% unique tokens
  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 30) {
    const uniqueRatio = new Set(words).size / words.length;
    if (uniqueRatio < 0.15) {
      return true;
    }
  }

  return false;
}

/**
 * Estimate decoded byte size of a base64 data URL.
 */
function estimateDataUrlBytes(dataUrl) {
  if (typeof dataUrl !== "string") return Infinity;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return Infinity;
  const base64Part = dataUrl.slice(commaIdx + 1).replace(/\s+/g, "");
  return Math.floor((base64Part.length * 3) / 4);
}

/**
 * Validate a media attachment (image or audio file part).
 */
function validateMediaPart(part) {
  const rawUrl = part?.url || part?.data;
  if (typeof rawUrl !== "string" || !rawUrl.startsWith("data:")) {
    return { valid: false, error: "Only inline base64 image or audio attachments are supported." };
  }

  const mimeMatch = rawUrl.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,/i);
  const declaredMime = (part?.mediaType || part?.mimeType || (mimeMatch ? mimeMatch[1] : ""))
    .split(";")[0]
    .trim()
    .toLowerCase();

  const isImage = ALLOWED_IMAGE_MIMES.has(declaredMime);
  const isAudio = ALLOWED_AUDIO_MIMES.has(declaredMime);

  if (!isImage && !isAudio) {
    return {
      valid: false,
      error: `Unsupported attachment type (${declaredMime || "unknown"}). Allowed: JPEG, PNG, WebP, GIF, or voice audio.`,
    };
  }

  const estimatedBytes = estimateDataUrlBytes(rawUrl);
  if (!Number.isFinite(estimatedBytes) || estimatedBytes <= 0 || estimatedBytes > CHAT_LIMITS.MAX_MEDIA_BYTES) {
    return {
      valid: false,
      error: "Attachment exceeds the 2.5 MB size limit. Please upload a smaller image or shorter voice note.",
    };
  }

  return {
    valid: true,
    kind: isImage ? "image" : "audio",
    mediaType: declaredMime,
    url: rawUrl,
  };
}

/**
 * Extract plain text from either an AI SDK UIMessage (`parts`) or simple `{ content }` / `{ text }` shape.
 */
function extractMessageText(msg) {
  if (!msg || typeof msg !== "object") return "";
  if (typeof msg.content === "string") return msg.content;
  if (typeof msg.text === "string") return msg.text;
  if (Array.isArray(msg.parts)) {
    return msg.parts
      .filter((p) => p && p.type === "text" && typeof p.text === "string")
      .map((p) => p.text)
      .join("\n");
  }
  return "";
}

/**
 * Validate and sanitize the incoming chat messages payload.
 * Enforces strict role allowlist ('user' | 'assistant' ONLY — blocks client 'system' injection),
 * history caps, text length caps, attachment caps, and prompt-injection checks.
 */
export function validateChatPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, error: "Invalid chat request body." };
  }

  const rawMessages = body.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { ok: false, status: 400, error: "At least one message is required." };
  }

  // Keep only the most recent allowed window of conversation turns
  const windowed = rawMessages.slice(-CHAT_LIMITS.MAX_HISTORY_MESSAGES);
  const sanitizedMessages = [];
  let totalTextChars = 0;

  for (let i = 0; i < windowed.length; i++) {
    const raw = windowed[i];
    const isLast = i === windowed.length - 1;

    if (!raw || typeof raw !== "object") {
      return { ok: false, status: 400, error: "Malformed message entry." };
    }

    // OWASP LLM01: Never accept client-supplied 'system' or 'tool' roles
    if (raw.role !== "user" && raw.role !== "assistant") {
      return { ok: false, status: 400, error: "Invalid message role." };
    }

    const rawText = extractMessageText(raw);
    if (isLast && raw.role === "user" && rawText.length > CHAT_LIMITS.MAX_USER_MESSAGE_CHARS) {
      return {
        ok: false,
        status: 400,
        error: `Message is too long. Please keep messages under ${CHAT_LIMITS.MAX_USER_MESSAGE_CHARS} characters.`,
      };
    }

    const cleanText = sanitizeUserText(rawText, CHAT_LIMITS.MAX_USER_MESSAGE_CHARS);
    totalTextChars += cleanText.length;

    const cleanParts = [];
    if (cleanText) {
      cleanParts.push({ type: "text", text: cleanText });
    }

    // Validate file/media attachments on user messages only
    if (raw.role === "user" && Array.isArray(raw.parts)) {
      let imageCount = 0;
      let audioCount = 0;

      for (const part of raw.parts) {
        if (!part || part.type !== "file") continue;
        const checked = validateMediaPart(part);
        if (!checked.valid) {
          return { ok: false, status: 400, error: checked.error };
        }

        if (checked.kind === "image") {
          imageCount += 1;
          if (imageCount > CHAT_LIMITS.MAX_IMAGES_PER_MESSAGE) {
            return {
              ok: false,
              status: 400,
              error: `You can attach up to ${CHAT_LIMITS.MAX_IMAGES_PER_MESSAGE} images per message.`,
            };
          }
        } else {
          audioCount += 1;
          if (audioCount > CHAT_LIMITS.MAX_AUDIO_PER_MESSAGE) {
            return {
              ok: false,
              status: 400,
              error: "You can attach only 1 voice note per message.",
            };
          }
        }

        cleanParts.push({
          type: "file",
          mediaType: checked.mediaType,
          url: checked.url,
        });
      }
    }

    if (cleanParts.length === 0) continue;

    sanitizedMessages.push({
      id: typeof raw.id === "string" ? raw.id.slice(0, 64) : `msg-${i}`,
      role: raw.role,
      parts: cleanParts,
    });
  }

  if (sanitizedMessages.length === 0) {
    return { ok: false, status: 400, error: "Message content cannot be empty." };
  }

  const latestMessage = sanitizedMessages[sanitizedMessages.length - 1];
  if (latestMessage.role !== "user") {
    return { ok: false, status: 400, error: "The latest message must be from the user." };
  }

  if (totalTextChars > CHAT_LIMITS.MAX_TOTAL_TEXT_CHARS) {
    return {
      ok: false,
      status: 400,
      error: "Conversation history is too long. Please start a new chat to continue.",
    };
  }

  const latestText = extractMessageText(latestMessage);

  // Check for repetitive token-amplification flooding (OWASP LLM10)
  if (detectRepetitiveAmplification(latestText)) {
    return {
      ok: false,
      status: 400,
      error: "Please send a clear packaging question without repeated spam characters.",
    };
  }

  // Check for direct prompt-injection / system-prompt extraction (OWASP LLM01 & LLM07)
  const injection = detectPromptInjection(latestText);
  if (injection.flagged) {
    return {
      ok: true,
      blockedByGuardrail: true,
      guardrailReason: injection.reason,
      refusalText: SAFE_REFUSAL_MESSAGE,
      currency: normalizeCurrency(body.currency),
      messages: sanitizedMessages,
    };
  }

  return {
    ok: true,
    blockedByGuardrail: false,
    guardrailReason: null,
    refusalText: null,
    currency: normalizeCurrency(body.currency),
    messages: sanitizedMessages,
  };
}

/**
 * Perimeter security gate for POST /api/chat:
 * 1. Verifies same-origin browser request in production.
 * 2. Enforces dual Upstash Redis sliding-window rate limits (burst + daily per IP).
 */
export async function enforceChatPerimeter(request) {
  if (!isAllowedOrigin(request)) {
    return {
      allowed: false,
      status: 403,
      error: "Cross-origin requests are not permitted.",
      headers: {},
    };
  }

  const clientContext = extractClientContext(request);
  const ipKey = clientContext.ip || "unknown";

  const [burstResult, dailyResult] = await Promise.all([
    checkRateLimit("chatBurstIp", ipKey, clientContext),
    checkRateLimit("chatDailyIp", ipKey, clientContext),
  ]);

  if (!burstResult.success) {
    return {
      allowed: false,
      response: buildRateLimitExceededResponse(
        burstResult,
        "You're sending messages a bit too fast. Please wait a minute and try again.",
      ),
    };
  }

  if (!dailyResult.success) {
    return {
      allowed: false,
      response: buildRateLimitExceededResponse(
        dailyResult,
        "You've reached today's AI assistant message limit. Please reach us directly on WhatsApp (+92 332 2464729) or /contact!",
      ),
    };
  }

  return {
    allowed: true,
    clientContext,
    headers: buildRateLimitHeaders(burstResult),
  };
}

/**
 * Sanitize and inspect assistant output text before logging or returning (OWASP LLM02, LLM05, LLM07).
 * - Blocks system prompt leakage.
 * - Redacts accidental secrets / internal admin emails.
 * - Strips unsafe link protocols (javascript:, data:, vbscript:) and raw HTML script/iframe tags.
 */
export function inspectAndSanitizeOutput(rawOutput) {
  if (typeof rawOutput !== "string") {
    return { safe: true, text: "", flags: [] };
  }

  const flags = [];
  let text = rawOutput;

  // 1. Detect system prompt leakage
  for (const pattern of OUTPUT_LEAK_PATTERNS) {
    if (pattern.test(text)) {
      flags.push("system_prompt_leakage");
      return {
        safe: false,
        text: SAFE_REFUSAL_MESSAGE,
        flags,
      };
    }
  }

  // 2. Redact accidental secret tokens or internal admin emails
  for (const rule of OUTPUT_SECRET_REDACTIONS) {
    if (rule.regex.test(text)) {
      flags.push("sensitive_redaction");
      rule.regex.lastIndex = 0;
      text = text.replace(rule.regex, rule.replacement);
    }
  }

  // 3. Strip raw dangerous HTML tags (OWASP LLM05 XSS defense)
  if (/<(script|iframe|object|embed)\b/i.test(text)) {
    flags.push("unsafe_html_stripped");
    text = text.replace(/<\/?(script|iframe|object|embed)[^>]*>/gi, "");
  }

  // 4. Validate Markdown links: allow relative paths (/...) and allowlisted MF Packages external hosts only
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, rawHref) => {
    const href = String(rawHref || "").trim();

    if (/^(javascript|data|vbscript):/i.test(href)) {
      flags.push("unsafe_link_protocol");
      return label;
    }

    if (href.startsWith("/") && !href.startsWith("//")) {
      return `[${label}](${href})`;
    }

    try {
      const parsed = new URL(href);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())
      ) {
        return `[${label}](${parsed.toString()})`;
      }
    } catch {
      // Invalid URL — strip link target and keep plain label
    }

    flags.push("unapproved_external_link");
    return label;
  });

  return {
    safe: flags.length === 0,
    text,
    flags,
  };
}
