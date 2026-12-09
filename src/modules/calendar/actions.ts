"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { getCurrentUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { eventFormSchema, eventRescheduleSchema, eventUpdateSchema } from "./schemas/event";
import { createEvent, deleteEvent, rescheduleEvent, updateEvent } from "./services/calendar-service";

async function userTimeZone(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) return DEFAULT_TIMEZONE;
  const client = await createSupabaseServerClient();
  const { data } = await client.from("user_preferences").select("timezone").eq("user_id", user.id).maybeSingle();
  return data?.timezone ?? DEFAULT_TIMEZONE;
}

// FormData checkboxes are "on" or absent.
function normalize(formData: FormData) {
  const raw = formDataToObject(formData);
  return { ...raw, allDay: raw.allDay === "on" || raw.allDay === "true" };
}

export async function createEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const timeZone = await userTimeZone();
  return runAuthed(eventFormSchema, normalize(formData), ({ client, user }, values) =>
    createEvent(client, user.id, values, timeZone),
  );
}

export async function updateEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const preferenceTimeZone = await userTimeZone();
  return runAuthed(eventUpdateSchema, normalize(formData), ({ client }, values) =>
    updateEvent(client, values.id, values, values.timeZone ?? preferenceTimeZone, {
      startsAt: values.originalStartsAt,
      endsAt: values.originalEndsAt,
    }),
  );
}

export async function rescheduleEventAction(input: unknown): Promise<FormState> {
  return runAuthed(eventRescheduleSchema, input, ({ client }, values) => rescheduleEvent(client, values));
}

export async function deleteEventAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(z.object({ id: uuidSchema }), formDataToObject(formData), ({ client }, { id }) =>
    deleteEvent(client, id),
  );
}
