import type { CalendarEventRow } from "@/types/database";
import { dayBounds } from "@/lib/utils/dates";
import { isoToLocalDateTime, localDateTimeToIso, utcOffsetMinutes } from "./date-time";
import type { EventReschedule } from "../schemas/event";

export const DAY_MINUTES = 24 * 60;
export const SNAP_MINUTES = 15;

const DAY_MS = DAY_MINUTES * 60_000;

export type Schedule =
  { allDay: true; startDate: string; endDate: string } | { allDay: false; startsAt: string; endsAt: string };

/** Where the pointer is: a calendar day, plus minutes since local midnight when it is over a time column. */
export type DropTarget = { day: string; minute: number | null };

export type DragKind = "move" | "resize";

const utcDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export function addDaysToDate(iso: string, days: number): string {
  return new Date(utcDay(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / DAY_MS);
}

/** Adds minutes to a "YYYY-MM-DDTHH:mm" wall-clock value without involving any time zone. */
export function shiftLocalDateTime(value: string, minutes: number): string {
  const [date, time] = value.split("T");
  const [hh, mm] = time.split(":").map(Number);
  return new Date(utcDay(date) + (hh * 60 + mm + minutes) * 60_000).toISOString().slice(0, 16);
}

export function snapMinutes(minutes: number, step: number = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

const minuteOfDay = (local: string) => {
  const [hh, mm] = local.slice(11, 16).split(":").map(Number);
  return hh * 60 + mm;
};

/**
 * Formats a "YYYY-MM-DDTHH:mm" wall-clock value as a time of day. Written by hand rather than with Intl so the
 * server and the browser (which may ship different ICU data) render identical text during hydration.
 */
export function formatClock(local: string, locale: string): string {
  const [hh, mm] = local.slice(11, 16).split(":").map(Number);
  const minutes = String(mm).padStart(2, "0");
  if (locale === "vi") return `${String(hh).padStart(2, "0")}:${minutes}`;
  return `${hh % 12 === 0 ? 12 : hh % 12}:${minutes} ${hh < 12 ? "AM" : "PM"}`;
}

export function scheduleOf(event: CalendarEventRow): Schedule | null {
  if (event.all_day) {
    return event.start_date && event.end_date
      ? { allDay: true, startDate: event.start_date, endDate: event.end_date }
      : null;
  }
  return event.starts_at && event.ends_at ? { allDay: false, startsAt: event.starts_at, endsAt: event.ends_at } : null;
}

function sameSchedule(a: Schedule, b: Schedule): boolean {
  if (a.allDay && b.allDay) return a.startDate === b.startDate && a.endDate === b.endDate;
  if (!a.allDay && !b.allDay) {
    return Date.parse(a.startsAt) === Date.parse(b.startsAt) && Date.parse(a.endsAt) === Date.parse(b.endsAt);
  }
  return false;
}

/**
 * Moves an event by whole days and, for timed events, by minutes of wall-clock time. The new start snaps to the
 * grid and the duration is kept. Returns null when nothing would change.
 */
export function moveSchedule(
  event: CalendarEventRow,
  dayDelta: number,
  minuteDelta: number,
  timeZone: string,
): Schedule | null {
  const current = scheduleOf(event);
  if (!current) return null;
  let next: Schedule;
  if (current.allDay) {
    next = {
      allDay: true,
      startDate: addDaysToDate(current.startDate, dayDelta),
      endDate: addDaysToDate(current.endDate, dayDelta),
    };
  } else {
    const start = Date.parse(current.startsAt);
    const duration = Date.parse(current.endsAt) - start;
    const local = isoToLocalDateTime(current.startsAt, timeZone);
    const from = minuteOfDay(local);
    const snappedDelta = minuteDelta === 0 ? 0 : snapMinutes(from + minuteDelta) - from;
    const startsAt = localDateTimeToIso(
      shiftLocalDateTime(local, dayDelta * DAY_MINUTES + snappedDelta),
      timeZone,
      utcOffsetMinutes(start, timeZone),
    );
    next = { allDay: false, startsAt, endsAt: new Date(Date.parse(startsAt) + duration).toISOString() };
  }
  return sameSchedule(current, next) ? null : next;
}

/** Sets a timed event's end to `minute` (snapped) of local day `day`, keeping it at least one snap step long. */
export function resizeSchedule(
  event: CalendarEventRow,
  day: string,
  minute: number,
  timeZone: string,
): Schedule | null {
  const current = scheduleOf(event);
  if (!current || current.allDay) return null;
  const start = Date.parse(current.startsAt);
  const endLocal = shiftLocalDateTime(`${day}T00:00`, snapMinutes(minute));
  const end = Math.max(Date.parse(localDateTimeToIso(endLocal, timeZone)), start + SNAP_MINUTES * 60_000);
  const next: Schedule = {
    allDay: false,
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
  };
  return sameSchedule(current, next) ? null : next;
}

/**
 * Turns a drag from `origin` to `target` into a new schedule. Moving across days keeps the time of day; vertical
 * movement only counts when both points are over time columns, and all-day events never gain a time. Resizing
 * changes the end within the day the drag started on.
 */
export function resolveDrag(
  event: CalendarEventRow,
  kind: DragKind,
  origin: DropTarget,
  target: DropTarget,
  timeZone: string,
): Schedule | null {
  if (kind === "resize") {
    if (event.all_day || target.minute === null) return null;
    return resizeSchedule(event, origin.day, target.minute, timeZone);
  }
  const minuteDelta =
    !event.all_day && origin.minute !== null && target.minute !== null ? target.minute - origin.minute : 0;
  return moveSchedule(event, daysBetween(origin.day, target.day), minuteDelta, timeZone);
}

export function applySchedule(event: CalendarEventRow, schedule: Schedule): CalendarEventRow {
  return schedule.allDay
    ? {
        ...event,
        all_day: true,
        start_date: schedule.startDate,
        end_date: schedule.endDate,
        starts_at: null,
        ends_at: null,
      }
    : {
        ...event,
        all_day: false,
        start_date: null,
        end_date: null,
        starts_at: schedule.startsAt,
        ends_at: schedule.endsAt,
      };
}

export function reschedulePayload(event: CalendarEventRow, schedule: Schedule): EventReschedule {
  return { id: event.id, expectedUpdatedAt: event.updated_at, ...schedule };
}

export type TimedSegment = {
  event: CalendarEventRow;
  startMinute: number;
  endMinute: number;
  /** The segment holds the event's real start / end (false when the event continues from or into another day). */
  isStart: boolean;
  isEnd: boolean;
  column: number;
  columns: number;
};

/**
 * Clips timed events to local day `day` and places overlapping ones side by side: each group of transitively
 * overlapping segments shares one column count, and each segment takes the first free column. Overlap is based on
 * the rendered extent, including any minimum height needed to keep short events interactive.
 */
export function layoutDay(
  events: CalendarEventRow[],
  day: string,
  timeZone: string,
  minDisplayMinutes: number,
): TimedSegment[] {
  const { start: dayStart, end: dayEnd } = dayBounds(day, timeZone);
  const segments: TimedSegment[] = [];
  for (const event of events) {
    if (event.all_day || !event.starts_at || !event.ends_at) continue;
    const start = Date.parse(event.starts_at);
    const end = Date.parse(event.ends_at);
    if (end <= dayStart.getTime() || start >= dayEnd.getTime()) continue;
    const isStart = start >= dayStart.getTime();
    const isEnd = end <= dayEnd.getTime();
    const startMinute = isStart ? minuteOfDay(isoToLocalDateTime(event.starts_at, timeZone)) : 0;
    const wallEnd = end >= dayEnd.getTime() ? DAY_MINUTES : minuteOfDay(isoToLocalDateTime(event.ends_at, timeZone));
    const endMinute = Math.min(DAY_MINUTES, Math.max(wallEnd, startMinute + minDisplayMinutes));
    segments.push({ event, startMinute, endMinute, isStart, isEnd, column: 0, columns: 1 });
  }
  segments.sort(
    (a, b) =>
      a.startMinute - b.startMinute ||
      b.endMinute - b.startMinute - (a.endMinute - a.startMinute) ||
      a.event.id.localeCompare(b.event.id),
  );

  let group: TimedSegment[] = [];
  let columnEnds: number[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    for (const segment of group) segment.columns = columnEnds.length;
    group = [];
    columnEnds = [];
  };
  for (const segment of segments) {
    if (segment.startMinute >= groupEnd) closeGroup();
    let column = columnEnds.findIndex((columnEnd) => columnEnd <= segment.startMinute);
    if (column === -1) column = columnEnds.push(0) - 1;
    columnEnds[column] = segment.endMinute;
    segment.column = column;
    group.push(segment);
    groupEnd = Math.max(groupEnd, segment.endMinute);
  }
  closeGroup();
  return segments;
}
