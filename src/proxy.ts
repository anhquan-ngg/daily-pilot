import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { refreshSession } from "@/lib/supabase/proxy";

const handleI18n = createIntlMiddleware(routing);

const PUBLIC_SEGMENTS = new Set(["login"]);

function isPublicPath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  // segments[0] is the locale prefix.
  return segments.length === 2 && PUBLIC_SEGMENTS.has(segments[1]);
}

export async function proxy(request: NextRequest) {
  const response = handleI18n(request);

  // Redirects produced by next-intl (e.g. "/" -> "/vi") need no auth check.
  if (response.headers.has("location")) {
    return response;
  }

  const user = await refreshSession(request, response);
  const { pathname } = request.nextUrl;

  if (!user && !isPublicPath(pathname)) {
    const locale = pathname.split("/").filter(Boolean)[0] ?? routing.defaultLocale;
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${locale}/login`;
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname);
    const redirectResponse = NextResponse.redirect(loginUrl);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: "/((?!api|auth|trpc|_next|_vercel|.*\\..*).*)",
};
