import { NextResponse } from "next/server";

const BASE_CURRENCY = "PKR";

/**
 * GET /api/currency
 * Server-side proxy for ExchangeRate-API so the API key is never exposed to the browser.
 * Set CURRENCY_API_KEY in your environment variables (falls back to NEXT_PUBLIC_CURRENCY_API_KEY
 * for backwards compatibility until migrated).
 */
export async function GET() {
  const apiKey =
    process.env.CURRENCY_API_KEY || process.env.NEXT_PUBLIC_CURRENCY_API_KEY;

  if (!apiKey) {
    console.error("Missing CURRENCY_API_KEY environment variable");
    return NextResponse.json(
      { error: "Currency service is not configured." },
      { status: 500 },
    );
  }

  try {
    const response = await fetch(
      `https://v6.exchangerate-api.com/v6/${apiKey}/latest/${BASE_CURRENCY}`,
      {
        next: { revalidate: 43200 }, // Cache exchange rates for 1 hour
      },
    );

    if (!response.ok) {
      throw new Error(`ExchangeRate API responded with status ${response.status}`);
    }

    const data = await response.json();

    if (data.result !== "success" || !data.conversion_rates) {
      throw new Error(data["error-type"] || "Invalid exchange rate response");
    }

    return NextResponse.json({
      base_code: data.base_code || BASE_CURRENCY,
      conversion_rates: data.conversion_rates,
    });
  } catch (error) {
    console.error("Error fetching exchange rates:", error);
    return NextResponse.json(
      { error: "Failed to fetch exchange rates." },
      { status: 502 },
    );
  }
}
