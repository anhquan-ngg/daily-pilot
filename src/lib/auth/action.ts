import "server-only";
import { revalidatePath } from "next/cache";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { ZodType } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { fail, flattenZodErrors, mapDbError, ok, type ActionResult } from "@/lib/validation/result";
import type { Database } from "@/types/database";

export type FormState = ActionResult | null;

type Ctx = { client: SupabaseClient<Database>; user: User };

type DbOutcome = { error: { code?: string; message?: string } | null };

/** Turns FormData into a plain object, dropping empty strings so optional fields stay optional. */
export function formDataToObject(formData: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || value === "") continue;
    out[key] = value;
  }
  return out;
}

/**
 * Authenticates, validates input with Zod and runs `handler`. Database errors are mapped
 * to safe codes; nothing from the database is returned to the client verbatim.
 */
export async function runAuthed<S>(
  schema: ZodType<S>,
  raw: unknown,
  handler: (ctx: Ctx, values: S) => PromiseLike<DbOutcome>,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("unauthenticated");

  const parsed = schema.safeParse(raw);
  if (!parsed.success) return fail("invalid", flattenZodErrors(parsed.error.issues));

  const client = await createSupabaseServerClient();
  try {
    const { error } = await handler({ client, user }, parsed.data);
    if (error) return fail(mapDbError(error));
    revalidatePath("/", "layout");
    return ok();
  } catch {
    return fail("unknown");
  }
}
