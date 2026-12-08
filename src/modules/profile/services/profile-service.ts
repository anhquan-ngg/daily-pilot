import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PreferencesRow } from "@/types/database";
import type { PreferencesValues } from "../schemas/preferences";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

export const DEFAULT_PREFERENCES: Omit<PreferencesRow, "user_id" | "created_at" | "updated_at"> = {
  locale: "vi",
  timezone: DEFAULT_TIMEZONE,
  currency: "VND",
  theme: "system",
  week_starts_on: 1,
  focus_minutes: 25,
  short_break_minutes: 5,
  long_break_minutes: 15,
};

export async function getProfileAndPreferences(client: Client, userId: string) {
  const [profile, prefs] = await Promise.all([
    client.from("profiles").select("*").eq("id", userId).maybeSingle(),
    client.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (prefs.error) throw prefs.error;
  return {
    profile: profile.data,
    preferences: prefs.data ? { ...DEFAULT_PREFERENCES, ...prefs.data } : { ...DEFAULT_PREFERENCES, user_id: userId },
  };
}

export async function savePreferences(client: Client, userId: string, values: PreferencesValues) {
  const prefs = await client
    .from("user_preferences")
    .update({
      locale: values.locale,
      theme: values.theme,
      timezone: values.timezone,
      currency: values.currency,
      week_starts_on: values.weekStartsOn,
      focus_minutes: values.focusMinutes,
      short_break_minutes: values.shortBreakMinutes,
      long_break_minutes: values.longBreakMinutes,
    })
    .eq("user_id", userId);
  if (prefs.error) return prefs;
  return client
    .from("profiles")
    .update({ display_name: values.displayName || null })
    .eq("id", userId);
}
