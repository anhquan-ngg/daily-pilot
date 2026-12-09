import { TZDate } from "@date-fns/tz";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarEventRow, Database } from "@/types/database";
import type { EventFormValues, EventReschedule } from "../schemas/event";
import { rangeBounds, type DateRange } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC offset in minutes (east positive) of `timeZone` at the instant `ms`. */
export function utcOffsetMinutes(ms: number, timeZone: string): number {
  return -new TZDate(ms, timeZone).getTimezoneOffset();
}

/**
 * Interprets "YYYY-MM-DDTHH:mm" as wall-clock time in `timeZone` and returns the UTC ISO instant.
 * During a DST fall-back the same wall-clock time occurs twice; `preferOffsetMinutes` selects the occurrence
 * with that UTC offset, otherwise the default resolution applies.
 */
export function localDateTimeToIso(value: string, timeZone: string, preferOffsetMinutes?: number): string {
  const [date, time] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const resolved = new TZDate(y, m - 1, d, hh, mm, 0, timeZone).getTime();
  if (preferOffsetMinutes !== undefined) {
    const wall = Date.UTC(y, m - 1, d, hh, mm);
    for (const probe of [wall - DAY_MS, wall + DAY_MS]) {
      const instant = wall - utcOffsetMinutes(probe, timeZone) * 60_000;
      if (
        utcOffsetMinutes(instant, timeZone) === preferOffsetMinutes &&
        isoToLocalDateTime(new Date(instant).toISOString(), timeZone) === value
      ) {
        return new Date(instant).toISOString();
      }
    }
  }
  return new Date(resolved).toISOString();
}

/** Formats a UTC ISO timestamp as "YYYY-MM-DDTHH:mm" in `timeZone` for `<input type="datetime-local">`. */
export function isoToLocalDateTime(iso: string, timeZone: string): string {
  const z = new TZDate(new Date(iso).getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}T${pad(z.getHours())}:${pad(z.getMinutes())}`;
}

/**
 * Converts an edited local value back to UTC. An untouched value keeps its stored instant exactly (so a
 * repeated DST hour is not shifted); a changed value prefers the original UTC offset when its wall-clock time is ambiguous.
 */
export function resolveLocalDateTime(value: string, timeZone: string, originalIso?: string | null): string {
  if (!originalIso) return localDateTimeToIso(value, timeZone);
  const original = new Date(originalIso);
  if (Number.isNaN(original.getTime())) return localDateTimeToIso(value, timeZone);
  if (isoToLocalDateTime(original.toISOString(), timeZone) === value) return original.toISOString();
  return localDateTimeToIso(value, timeZone, utcOffsetMinutes(original.getTime(), timeZone));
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

export type OriginalInstants = { startsAt?: string | null; endsAt?: string | null };

function toRow(values: EventFormValues, timeZone: string, original?: OriginalInstants) {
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
        starts_at: resolveLocalDateTime(values.start, timeZone, original?.startsAt),
        ends_at: resolveLocalDateTime(values.end, timeZone, original?.endsAt),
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

export function updateEvent(
  client: Client,
  id: string,
  values: EventFormValues,
  timeZone: string,
  original?: OriginalInstants,
) {
  return client
    .from("calendar_events")
    .update({
      title: values.title,
      description: values.description ?? null,
      category: values.category,
      ...toRow(values, timeZone, original),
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
