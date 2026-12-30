import { NextResponse } from "next/server";
import { slugifyProductName } from "@/config/utils/slugify";

const LEGACY_WP_PARAMS = ["wc-ajax", "elementor_page_id"];

export function proxy(request) {
  const { pathname, searchParams } = request.nextUrl;

  if (LEGACY_WP_PARAMS.some((param) => searchParams.has(param))) {
    return new NextResponse("Gone", {
      status: 410,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  // 301 redirect legacy /shop/[Encoded%20Product%20Name](/[productId]) URLs
  // to clean lowercase hyphenated slugs (e.g., /shop/brown-kraft-paper-standup-pouch).
  if (pathname.startsWith("/shop/")) {
    const rawSegments = pathname
      .slice("/shop/".length)
      .split("/")
      .filter(Boolean);

    if (rawSegments.length >= 1) {
      const rawProductSegment = rawSegments[0];
      let decodedSegment = rawProductSegment;
      try {
        decodedSegment = decodeURIComponent(rawProductSegment);
      } catch {
        // Keep raw segment if percent-encoding is malformed
      }

      const cleanSlug = slugifyProductName(decodedSegment);
      const hasTrailingSlash = pathname.length > 1 && pathname.endsWith("/");

      if (cleanSlug && (rawProductSegment !== cleanSlug || hasTrailingSlash)) {
        const restSegments = rawSegments.slice(1);
        const targetPath =
          restSegments.length > 0
            ? `/shop/${cleanSlug}/${restSegments.join("/")}`
            : `/shop/${cleanSlug}`;

        const redirectUrl = new URL(targetPath, request.url);
        redirectUrl.search = request.nextUrl.search;
        return NextResponse.redirect(redirectUrl, 301);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2)$).*)",
  ],
};
