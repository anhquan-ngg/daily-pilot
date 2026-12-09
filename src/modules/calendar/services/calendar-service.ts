import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarEventRow, Database } from "@/types/database";
import type { EventReschedule, ResolvedEventForm } from "../schemas/event";
import { rangeBounds, type DateRange } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

export async function listEvents(client: Client, range: DateRange, timeZone: string) {
  const { start, end } = rangeBounds(range, timeZone);
  const [timed, allDay] = await Promise.all([
    client
      .from("calendar_events")
      .select("*")
      .eq("all_day", false)
      .lt("starts_at", end.toISOString())
      .gt("ends_at", start.toISOString())
      .order("starts_at"),
    client
      .from("calendar_events")
      .select("*")
      .eq("all_day", true)
      .lte("start_date", range.to)
      .gte("end_date", range.from)
      .order("start_date"),
  ]);
  if (timed.error) throw timed.error;
  if (allDay.error) throw allDay.error;
  return [...allDay.data, ...timed.data] as CalendarEventRow[];
}

function toRow(values: ResolvedEventForm) {
  return values.allDay
    ? {
        all_day: true,
        start_date: values.start,
        end_date: values.end,
        starts_at: null,
        ends_at: null,
      }
    : {
        all_day: false,
        start_date: null,
        end_date: null,
        starts_at: values.start,
        ends_at: values.end,
      };
}

export function createEvent(client: Client, userId: string, values: ResolvedEventForm) {
  return client
    .from("calendar_events")
    .insert({
      user_id: userId,
      title: values.title,
      description: values.description ?? null,
      category: values.category,
      ...toRow(values),
    })
    .select("id")
    .single();
}

export function updateEvent(client: Client, id: string, values: ResolvedEventForm) {
  return client
    .from("calendar_events")
    .update({
      title: values.title,
      description: values.description ?? null,
      category: values.category,
      ...toRow(values),
    })
    .eq("id", id)
    .select("id")
    .single();
}

/** Postgres `serialization_failure`, mapped to the `stale` error code. */
const STALE_WRITE = { code: "40001", message: "Event changed since it was loaded" };

/**
 * Moves or resizes an event without touching its other fields. The update only matches the version the client
 * rendered, so a drag based on stale data is rejected instead of overwriting a newer edit.
 */
export async function rescheduleEvent(client: Client, schedule: EventReschedule) {
  const { data, error } = await client
    .from("calendar_events")
    .update(
      schedule.allDay
        ? {
            all_day: true,
            start_date: schedule.startDate,
            end_date: schedule.endDate,
            starts_at: null,
            ends_at: null,
          }
        : {
            all_day: false,
            start_date: null,
            end_date: null,
            starts_at: new Date(schedule.startsAt).toISOString(),
            ends_at: new Date(schedule.endsAt).toISOString(),
          },
    )
    .eq("id", schedule.id)
    .eq("updated_at", schedule.expectedUpdatedAt)
    .select("id")
    .maybeSingle();
  if (error) return { error };
  return { error: data ? null : STALE_WRITE };
}

export function deleteEvent(client: Client, id: string) {
  return client.from("calendar_events").delete().eq("id", id).select("id").single();
}
