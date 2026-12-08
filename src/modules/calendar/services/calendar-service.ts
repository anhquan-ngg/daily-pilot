import { TZDate } from "@date-fns/tz";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarEventRow, Database } from "@/types/database";
import type { EventFormValues } from "../schemas/event";
import { rangeBounds, type DateRange } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

/** Interprets "YYYY-MM-DDTHH:mm" as wall-clock time in `timeZone` and returns the UTC ISO instant. */
export function localDateTimeToIso(value: string, timeZone: string): string {
  const [date, time] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, timeZone).getTime()).toISOString();
}

/** Formats a UTC ISO timestamp as "YYYY-MM-DDTHH:mm" in `timeZone` for `<input type="datetime-local">`. */
export function isoToLocalDateTime(iso: string, timeZone: string): string {
  const z = new TZDate(new Date(iso).getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}T${pad(z.getHours())}:${pad(z.getMinutes())}`;
}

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

function toRow(values: EventFormValues, timeZone: string) {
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
        starts_at: localDateTimeToIso(values.start, timeZone),
        ends_at: localDateTimeToIso(values.end, timeZone),
      };
}

export function createEvent(client: Client, userId: string, values: EventFormValues, timeZone: string) {
  return client
    .from("calendar_events")
    .insert({
      user_id: userId,
      title: values.title,
      description: values.description ?? null,
      category: values.category,
      ...toRow(values, timeZone),
    })
    .select("id")
    .single();
}

export function updateEvent(client: Client, id: string, values: EventFormValues, timeZone: string) {
  return client
    .from("calendar_events")
    .update({
      title: values.title,
      description: values.description ?? null,
      category: values.category,
      ...toRow(values, timeZone),
    })
    .eq("id", id)
    .select("id")
    .single();
}

export function deleteEvent(client: Client, id: string) {
  return client.from("calendar_events").delete().eq("id", id).select("id").single();
}
