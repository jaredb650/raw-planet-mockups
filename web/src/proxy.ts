/**
 * Two small jobs:
 *
 * 1. Optimistic gate for /admin: bounce visitors without a session cookie to
 *    the login page. Real verification happens in requireAdmin() on every
 *    page, server action and admin API route.
 *
 * 2. Editor preview: a public page opened with `?rp_preview=…` by someone who
 *    has an admin cookie gets an `x-rp-preview` request header, which
 *    `lib/site-content-view.ts` (after verifying the session) uses to show
 *    the owner's unpublished draft. The header alone grants nothing: the
 *    getter re-checks the admin session, and a copy sent by a browser on a
 *    preview URL is replaced here.
 */
import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_HEADER, PREVIEW_PARAM } from "@/lib/cms/preview";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (!pathname.startsWith("/admin/login") && !req.cookies.has("rp_admin")) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  const headers = new Headers(req.headers);
  headers.delete(PREVIEW_HEADER);
  const preview = req.nextUrl.searchParams.get(PREVIEW_PARAM);
  if (preview && req.cookies.has("rp_admin")) headers.set(PREVIEW_HEADER, preview.slice(0, 120));
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    "/admin/:path*",
    // Public pages, only when the preview parameter is present (so normal visits never run this).
    { source: "/((?!api|_next|admin|media|.*\\..*).*)", has: [{ type: "query", key: "rp_preview" }] },
  ],
};
