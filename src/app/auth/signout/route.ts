import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// POST only: a cross-site GET must not be able to sign the user out.
export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  if (request.headers.get("origin") !== origin) {
    return new NextResponse(null, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(`${origin}/${routing.defaultLocale}/login`, { status: 303 });
}
