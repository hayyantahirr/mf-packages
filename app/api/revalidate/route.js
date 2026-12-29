import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

/**
 * POST /api/revalidate
 * On-demand cache invalidation endpoint for the MF Packages storefront.
 *
 * Authentication:
 *   Header: x-revalidate-secret: <REVALIDATE_SECRET>
 *   (or Authorization: Bearer <REVALIDATE_SECRET>)
 *
 * Optional JSON body:
 *   {
 *     "tag": "products",                  // single tag
 *     "tags": ["products", "product-id"], // multiple tags
 *     "productId": "abc123",              // convenience: adds "product-abc123"
 *     "productName": "Kraft Pouch"        // convenience: adds "product-name-Kraft Pouch"
 *   }
 *
 * If no tags are provided, defaults to ["products"].
 */
export async function POST(request) {
  const secret = process.env.REVALIDATE_SECRET;

  if (!secret) {
    console.error("Missing REVALIDATE_SECRET environment variable");
    return NextResponse.json(
      { error: "Revalidation endpoint is not configured." },
      { status: 500 },
    );
  }

  const headerSecret = request.headers.get("x-revalidate-secret");
  const authHeader = request.headers.get("authorization");
  const bearerSecret = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const providedSecret = headerSecret || bearerSecret;

  if (!providedSecret || providedSecret !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body = {};
  try {
    const text = await request.text();
    if (text) {
      body = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const tagSet = new Set();

  if (typeof body.tag === "string" && body.tag.trim()) {
    tagSet.add(body.tag.trim());
  }

  if (Array.isArray(body.tags)) {
    for (const t of body.tags) {
      if (typeof t === "string" && t.trim()) {
        tagSet.add(t.trim());
      }
    }
  }

  if (typeof body.productId === "string" && body.productId.trim()) {
    tagSet.add(`product-${body.productId.trim()}`);
  }

  if (typeof body.productName === "string" && body.productName.trim()) {
    tagSet.add(`product-name-${body.productName.trim()}`);
  }

  if (tagSet.size === 0) {
    tagSet.add("products");
  }

  const tags = Array.from(tagSet);

  for (const tag of tags) {
    revalidateTag(tag, "max");
  }

  return NextResponse.json({
    revalidated: true,
    tags,
    timestamp: new Date().toISOString(),
  });
}
