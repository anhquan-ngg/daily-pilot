"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { getCurrentUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { manualEntrySchema, timerStartSchema } from "./schemas/time-entry";
import { createManualEntry, deleteEntry, startTimer, stopTimer } from "./services/time-service";

export async function startTimerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(timerStartSchema, formDataToObject(formData), ({ client }, values) => startTimer(client, values));
}

export async function stopTimerAction(): Promise<FormState> {
  return runAuthed(z.object({}), {}, ({ client }) => stopTimer(client));
}

export async function createManualEntryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  let timeZone = DEFAULT_TIMEZONE;
  if (user) {
    const client = await createSupabaseServerClient();
    const { data } = await client.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle();
    timeZone = data?.timezone ?? DEFAULT_TIMEZONE;
  }
  return runAuthed(manualEntrySchema, formDataToObject(formData), ({ client, user: u }, values) =>
    createManualEntry(client, u.id, values, timeZone),
  );
}

export async function deleteEntryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(z.object({ id: uuidSchema }), formDataToObject(formData), ({ client }, { id }) =>
    deleteEntry(client, id),
  );
}
