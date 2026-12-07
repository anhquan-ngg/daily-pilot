import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfileAndPreferences } from "@/modules/profile/services/profile-service";
import { getCurrentUser } from "./session";

/** Authenticated user plus their preferences and a Supabase client, memoized per request. */
export const getAppContext = cache(async (locale: string) => {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  const client = await createSupabaseServerClient();
  const { profile, preferences } = await getProfileAndPreferences(client, user.id);
  return { user, client, profile, preferences };
});
