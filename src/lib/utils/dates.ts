import { TZDate } from "@date-fns/tz";
import { addDays, endOfMonth, endOfWeek, endOfYear, format, startOfMonth, startOfWeek, startOfYear } from "date-fns";

export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Calendar date (YYYY-MM-DD) of `now` in `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return format(new TZDate(now, timeZone), "yyyy-MM-dd");
}

export type DateRange = { from: string; to: string };
export type RangePreset = "today" | "week" | "month" | "year" | "custom";

export function rangeFor(
  preset: Exclude<RangePreset, "custom">,
  timeZone: string,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 1,
  now: Date = new Date(),
): DateRange {
  const local = new TZDate(now, timeZone);
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");
  switch (preset) {
    case "today":
      return { from: fmt(local), to: fmt(local) };
    case "week":
      return { from: fmt(startOfWeek(local, { weekStartsOn })), to: fmt(endOfWeek(local, { weekStartsOn })) };
    case "month":
      return { from: fmt(startOfMonth(local)), to: fmt(endOfMonth(local)) };
    case "year":
      return { from: fmt(startOfYear(local)), to: fmt(endOfYear(local)) };
  }
}

export function parseRange(
  params: { range?: string; from?: string; to?: string },
  timeZone: string,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 1,
  now: Date = new Date(),
): { preset: RangePreset; range: DateRange } {
  if (params.range === "custom" && params.from && params.to && isIsoDate(params.from) && isIsoDate(params.to)) {
    const [from, to] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
    return { preset: "custom", range: { from, to } };
  }
  const preset =
    params.range === "today" || params.range === "week" || params.range === "year" ? params.range : "month";
  return { preset, range: rangeFor(preset, timeZone, weekStartsOn, now) };
}

/** UTC instants bounding the local calendar day `date` in `timeZone` (end exclusive). */
export function dayBounds(date: string, timeZone: string): { start: Date; end: Date } {
  const [y, m, d] = date.split("-").map(Number);
  const start = new TZDate(y, m - 1, d, 0, 0, 0, timeZone);
  const next = addDays(new TZDate(y, m - 1, d, 12, 0, 0, timeZone), 1);
  const end = new TZDate(next.getFullYear(), next.getMonth(), next.getDate(), 0, 0, 0, timeZone);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()) };
}

/** UTC instants bounding the inclusive local date range (end exclusive). */
export function rangeBounds(range: DateRange, timeZone: string): { start: Date; end: Date } {
  return { start: dayBounds(range.from, timeZone).start, end: dayBounds(range.to, timeZone).end };
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
