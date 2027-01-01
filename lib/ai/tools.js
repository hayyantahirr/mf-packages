import { tool } from "ai";
import { z } from "zod";
import {
  calculateQuoteForAI,
  CAPACITY_GUIDE_KEYS,
  getProductDetailsForAI,
  normalizeCurrency,
  recommendSizesByCapacity,
  searchCatalog,
} from "@/lib/ai/catalog";

const CURRENCY_ENUM = z.enum(["PKR", "USD", "CNY", "GBP", "EUR"]);

/**
 * Create the strictly read-only toolset for the MF Packages AI Assistant.
 *
 * Security alignment (OWASP LLM06 Excessive Agency & LLM09 Misinformation):
 * - Read-only catalog and deterministic quote tools ONLY (no write, order, email, or admin tools).
 * - Strict Zod input bounds prevent oversized inputs or arbitrary Firestore queries.
 * - Errors return sanitized user-safe objects without leaking stack traces or internals.
 */
export function createCatalogTools({ defaultCurrency = "PKR" } = {}) {
  const safeDefaultCurrency = normalizeCurrency(defaultCurrency);

  return {
    searchProducts: tool({
      description:
        "Search the MF Packages wholesale pouch catalog using normalized English keywords, optional category, or in-stock filter. Always translate non-English customer queries into concise English packaging keywords before calling this tool.",
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .max(120)
          .optional()
          .describe(
            "English packaging search keywords (e.g. 'coffee pouch', 'kraft window', 'retort', '15x20').",
          ),
        category: z
          .string()
          .trim()
          .max(80)
          .optional()
          .describe("Optional category name filter (e.g. 'Coffee Pouches', 'Kraft Paper Pouches')."),
        inStockOnly: z
          .boolean()
          .optional()
          .describe("Set true to return only collections with at least one in-stock size."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(10)
          .optional()
          .describe("Maximum number of matching collections to return (1–10, default 6)."),
      }),
      execute: async ({ query = "", category = "", inStockOnly = false, limit = 6 }) => {
        try {
          return await searchCatalog({ query, category, inStockOnly, limit });
        } catch (err) {
          console.error("searchProducts tool error:", err);
          return {
            totalMatches: 0,
            results: [],
            error: "Unable to search the product catalog right now. Please browse /shop or try again.",
          };
        }
      },
    }),

    getProductDetails: tool({
      description:
        "Fetch verified specifications, available sizes, stock status, material layers, capacity guide, custom printing surcharge, canonical /shop URLs, and PKR tier prices for a specific product collection (by slug) or exact size variation (by productId).",
      inputSchema: z.object({
        slug: z
          .string()
          .trim()
          .min(1)
          .max(160)
          .optional()
          .describe("Product collection slug from the catalog index (e.g. '8-sided-seal-coffee-pouch')."),
        productId: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe("Specific Firestore variation document ID when inspecting one exact size."),
      }),
      execute: async ({ slug, productId }) => {
        if (!slug && !productId) {
          return {
            found: false,
            error: "Provide either a product slug or a productId.",
          };
        }

        try {
          return await getProductDetailsForAI({ slug, productId });
        } catch (err) {
          console.error("getProductDetails tool error:", err);
          return {
            found: false,
            error: "Unable to load product specifications right now. Please visit /shop.",
          };
        }
      },
    }),

    calculateQuote: tool({
      description:
        "Deterministically calculate exact unit price, bulk subtotal, tier discount, MOQ compliance, and live currency conversion for a specific product variation and quantity. Always use this tool instead of calculating prices mentally.",
      inputSchema: z.object({
        productId: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe("Exact Firestore variation document ID (preferred when known)."),
        slug: z
          .string()
          .trim()
          .min(1)
          .max(160)
          .optional()
          .describe("Product collection slug when productId is not yet known."),
        size: z
          .string()
          .trim()
          .max(60)
          .optional()
          .describe("Optional pouch size string (e.g. '15x22+8' or '40X20') to resolve a variation within a collection."),
        quantity: z
          .number()
          .int()
          .min(1)
          .max(1000000)
          .describe("Requested number of pieces (e.g. 50, 100, 500, 1000)."),
        currency: CURRENCY_ENUM.optional().describe(
          "Target display currency (PKR, USD, CNY, GBP, or EUR). Defaults to the customer's active storefront currency.",
        ),
        includeShipping: z
          .boolean()
          .optional()
          .describe(
            "Set true only if the customer asks for an online checkout total including the standard PKR 1,500 storefront shipping fee.",
          ),
      }),
      execute: async ({
        productId,
        slug,
        size,
        quantity,
        currency,
        includeShipping = false,
      }) => {
        if (!productId && !slug) {
          return {
            found: false,
            error: "Provide either a productId or a product slug to calculate a quote.",
          };
        }

        try {
          return await calculateQuoteForAI({
            productId,
            slug,
            size,
            quantity,
            currency: currency || safeDefaultCurrency,
            includeShipping,
          });
        } catch (err) {
          console.error("calculateQuote tool error:", err);
          return {
            found: false,
            error: "Unable to calculate pricing right now. Please check the product page on /shop or contact us at /contact.",
          };
        }
      },
    }),

    recommendSizeByCapacity: tool({
      description:
        "Recommend exact MF Packages pouch sizes using our verified Firestore size guides (capacitySpecs) when a customer says what product and weight they want to pack (e.g., '250g chai', '500g masala', '1kg pink salt', '100g dry fruits'). Always convert kg to grams before calling (1kg = 1000).",
      inputSchema: z.object({
        itemType: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .describe(
            `What the customer wants to pack — map to the closest density category from: ${CAPACITY_GUIDE_KEYS.join(", ")} (or pass the item name like 'masala', 'tea', 'coffee', 'rice', 'dry fruits', 'salt', 'flour', 'powder', 'snacks').`,
          ),
        targetGrams: z
          .number()
          .positive()
          .max(50000)
          .describe("Desired net weight to pack in grams (e.g., 100, 250, 500, 1000 for 1kg)."),
        category: z
          .string()
          .trim()
          .max(80)
          .optional()
          .describe(
            "Optional preferred pouch category (e.g., 'Kraft paper standup pouch', 'Aluminum pouches', 'Retort pouches', 'Coffee pouches', 'Flat bottom pouches').",
          ),
        slug: z
          .string()
          .trim()
          .max(160)
          .optional()
          .describe("Optional specific product collection slug if the customer already picked one pouch style."),
        inStockOnly: z
          .boolean()
          .optional()
          .describe("Set true to prioritize only currently in-stock sizes."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(10)
          .optional()
          .describe("Max recommendations to return (default 6)."),
      }),
      execute: async ({
        itemType,
        targetGrams,
        category = "",
        slug = "",
        inStockOnly = false,
        limit = 6,
      }) => {
        try {
          return await recommendSizesByCapacity({
            itemType,
            targetGrams,
            category,
            slug,
            inStockOnly,
            limit,
          });
        } catch (err) {
          console.error("recommendSizeByCapacity tool error:", err);
          return {
            found: false,
            error: "Unable to check size guides right now. Please browse /shop or contact us at /contact.",
          };
        }
      },
    }),
  };
}

export const catalogTools = createCatalogTools();
