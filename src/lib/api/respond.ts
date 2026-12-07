import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type ApiError = { error: { code: string; message: string } };

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json<ApiError>(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/** Authenticates the request and hands a user-scoped client to `handler`. Never caches private data. */
export async function withUser(
  handler: (ctx: { client: SupabaseClient<Database>; user: User }) => Promise<Response>,
): Promise<Response> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return apiError(401, "unauthenticated", "Authentication required");
  try {
    return await handler({ client, user });
  } catch {
    return apiError(500, "internal", "Unexpected error");
  }
}

export const NO_STORE = { "Cache-Control": "private, no-store" } as const;
