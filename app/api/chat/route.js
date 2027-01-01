import { NextResponse } from "next/server";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
} from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { readJsonBodyWithLimit } from "@/lib/security/validation";
import { getCompactCatalogIndex } from "@/lib/ai/catalog";
import { buildSystemPrompt } from "@/lib/ai/systemPrompt";
import { createCatalogTools } from "@/lib/ai/tools";
import {
  CHAT_LIMITS,
  enforceChatPerimeter,
  inspectAndSanitizeOutput,
  validateChatPayload,
} from "@/lib/ai/guardrails";

export const maxDuration = 30;

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const GEMINI_SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_JAILBREAK", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
];

function getGeminiApiKey() {
  return (
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    ""
  );
}

/**
 * Stream a pre-approved static refusal in the exact AI SDK UIMessage stream format
 * without spending any Gemini API tokens.
 */
function buildStaticStreamResponse(text, headers = {}) {
  const stream = createUIMessageStream({
    execute({ writer }) {
      const partId = "guardrail-refusal";
      writer.write({ type: "start" });
      writer.write({ type: "text-start", id: partId });
      writer.write({ type: "text-delta", id: partId, delta: text });
      writer.write({ type: "text-end", id: partId });
      writer.write({ type: "finish" });
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers,
  });
}

/**
 * Map upstream provider errors into clean, safe user-facing messages
 * without ever exposing API keys, stack traces, or internal details.
 */
function toSafeErrorMessage(error) {
  const msg = String(error?.message || "").toLowerCase();
  const statusCode = Number(error?.statusCode || error?.status || 0);

  if (statusCode === 429 || msg.includes("quota") || msg.includes("resource_exhausted") || msg.includes("rate limit")) {
    return "Our AI assistant is temporarily busy due to high demand. Please try again in a minute or message us on WhatsApp (+92 332 2464729).";
  }

  if (statusCode === 401 || statusCode === 403 || msg.includes("api key")) {
    return "The AI assistant is temporarily unavailable. Please reach us directly on WhatsApp (+92 332 2464729) or /contact.";
  }

  return "Sorry, I ran into a temporary hiccup while generating a response. Please try again or reach us at /contact.";
}

export async function POST(request) {
  // 1. Perimeter check: production same-origin + Upstash dual IP rate limits
  const perimeter = await enforceChatPerimeter(request);
  if (!perimeter.allowed) {
    if (perimeter.response) return perimeter.response;
    return NextResponse.json(
      { error: perimeter.error || "Forbidden." },
      { status: perimeter.status || 403, headers: perimeter.headers || {} },
    );
  }

  // 2. Bounded JSON parsing (6 MB cap for multimodal attachments)
  const parsed = await readJsonBodyWithLimit(request, CHAT_LIMITS.MAX_PAYLOAD_BYTES);
  if (parsed.error) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: perimeter.headers },
    );
  }

  // 3. Payload validation, media allowlist, spam check, and prompt-injection screening
  const validated = validateChatPayload(parsed.data);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error },
      { status: validated.status || 400, headers: perimeter.headers },
    );
  }

  // 4. Intercept prompt-injection / extraction attempts at zero LLM token cost
  if (validated.blockedByGuardrail) {
    console.warn("[AI Chat] Blocked by input guardrail:", validated.guardrailReason);
    return buildStaticStreamResponse(validated.refusalText, perimeter.headers);
  }

  // 5. Verify Gemini API key is configured server-side
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "AI assistant is not configured yet. Add GOOGLE_GENERATIVE_AI_API_KEY in your environment variables.",
      },
      { status: 503, headers: perimeter.headers },
    );
  }

  try {
    // 6. Load 5-day cached compact catalog for CAG (non-fatal fallback if Firestore fails)
    let compactCatalog = [];
    try {
      compactCatalog = await getCompactCatalogIndex();
    } catch (catalogErr) {
      console.error("[AI Chat] Failed to load compact catalog for CAG:", catalogErr);
    }

    const instructions = buildSystemPrompt({
      compactCatalog,
      activeCurrency: validated.currency,
    });

    const tools = createCatalogTools({
      defaultCurrency: validated.currency,
    });

    const modelMessages = await convertToModelMessages(validated.messages, {
      tools,
      ignoreIncompleteToolCalls: true,
    });

    const googleProvider = createGoogleGenerativeAI({ apiKey });
    const modelId = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

    // 7. Stream grounded multimodal response via Gemini + read-only tools
    const result = streamText({
      model: googleProvider(modelId),
      instructions,
      messages: modelMessages,
      tools,
      stopWhen: isStepCount(CHAT_LIMITS.MAX_TOOL_STEPS),
      maxOutputTokens: CHAT_LIMITS.MAX_OUTPUT_TOKENS,
      temperature: 0.3,
      providerOptions: {
        google: {
          safetySettings: GEMINI_SAFETY_SETTINGS,
        },
      },
      onFinish({ text }) {
        const audit = inspectAndSanitizeOutput(text);
        if (!audit.safe) {
          console.warn("[AI Chat] Output guardrail flags detected:", audit.flags);
        }
      },
    });

    return result.toUIMessageStreamResponse({
      headers: perimeter.headers,
      onError(error) {
        console.error("[AI Chat] Stream error:", error?.message || error);
        return toSafeErrorMessage(error);
      },
    });
  } catch (err) {
    console.error("[AI Chat] Unexpected route error:", err?.message || err);
    return NextResponse.json(
      { error: toSafeErrorMessage(err) },
      { status: 500, headers: perimeter.headers },
    );
  }
}
