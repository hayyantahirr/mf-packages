import { NextResponse } from "next/server";

const LEGACY_WP_PARAMS = ["wc-ajax", "elementor_page_id"];

export function proxy(request) {
  const { searchParams } = request.nextUrl;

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

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2)$).*)",
  ],
};
