import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import type { CalendarEventRow } from "@/types/database";
import { isIsoDate, type DateRange } from "@/lib/utils/dates";

export type CalendarView = "day" | "week" | "month";

/** Day names formatted on the server, so client grids never hydrate with text from a different ICU build. */
export type DayLabels = Record<string, { weekday: string; full: string }>;

// Calendar math runs on UTC-anchored dates so it never depends on the server's local timezone.
const toUtc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function shiftDate(iso: string, view: CalendarView, direction: 1 | -1): string {
  const d = toUtc(iso);
  if (view === "day") d.setUTCDate(d.getUTCDate() + direction);
  else if (view === "week") d.setUTCDate(d.getUTCDate() + 7 * direction);
  else {
    // Clamp to the last day of the target month so Jan 31 -> Feb 28/29 instead of overflowing.
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + direction);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
  }
  return toIso(d);
}

export function visibleRange(iso: string, view: CalendarView, weekStartsOn: number): DateRange {
  const d = toUtc(iso);
  if (view === "day") return { from: iso, to: iso };
  const startOfWeek = (date: Date) => {
    const diff = (date.getUTCDay() - weekStartsOn + 7) % 7;
    return addDays(date, -diff);
  };
  if (view === "week") {
    const start = startOfWeek(d);
    return { from: toIso(start), to: toIso(addDays(start, 6)) };
  }
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  const start = startOfWeek(first);
  const end = addDays(startOfWeek(last), 6);
  return { from: toIso(start), to: toIso(end) };
}

export function daysIn(range: DateRange): string[] {
  const out: string[] = [];
  for (let d = toUtc(range.from); toIso(d) <= range.to; d = addDays(d, 1)) out.push(toIso(d));
  return out;
}

export function parseCalendarParams(
  params: { view?: string; date?: string },
  today: string,
): { view: CalendarView; date: string } {
  const view = params.view === "day" || params.view === "week" ? params.view : "month";
  const date = params.date && isIsoDate(params.date) ? params.date : today;
  return { view, date };
}

/** Groups events by local calendar day. Timed events appear on their start day; all-day events on every day they span. */
export function groupEventsByDay(events: CalendarEventRow[], range: DateRange, timeZone: string) {
  const byDay = new Map<string, CalendarEventRow[]>();
  const add = (day: string, event: CalendarEventRow) => {
    if (day < range.from || day > range.to) return;
    byDay.set(day, [...(byDay.get(day) ?? []), event]);
  };
  for (const event of events) {
    if (event.all_day && event.start_date && event.end_date) {
      for (const day of daysIn({ from: event.start_date, to: event.end_date })) add(day, event);
    } else if (event.starts_at) {
      add(format(new TZDate(new Date(event.starts_at), timeZone), "yyyy-MM-dd"), event);
    }
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => Number(b.all_day) - Number(a.all_day) || (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
  }
  return byDay;
}
