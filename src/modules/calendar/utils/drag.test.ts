import { describe, expect, it } from "vitest";
import type { CalendarEventRow } from "@/types/database";
import {
  addDaysToDate,
  applySchedule,
  daysBetween,
  formatClock,
  layoutDay,
  moveSchedule,
  reschedulePayload,
  resizeSchedule,
  resolveDrag,
  shiftLocalDateTime,
  snapMinutes,
} from "./drag";

const VN = "Asia/Ho_Chi_Minh";
const NY = "America/New_York";

const event = (over: Partial<CalendarEventRow>): CalendarEventRow => ({
  id: "1",
  user_id: "u",
  title: "t",
  description: null,
  all_day: false,
  starts_at: null,
  ends_at: null,
  start_date: null,
  end_date: null,
  category: "general",
  task_id: null,
  created_at: "",
  updated_at: "2026-03-01T00:00:00.123456+00:00",
  ...over,
});

// 09:00-10:30 on 2026-03-02 in Vietnam.
const standup = event({ starts_at: "2026-03-02T02:00:00.000Z", ends_at: "2026-03-02T03:30:00.000Z" });
const holiday = event({ all_day: true, start_date: "2026-03-02", end_date: "2026-03-03" });

describe("date helpers", () => {
  it("adds days and counts days across month and year ends", () => {
    expect(addDaysToDate("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToDate("2027-01-01", -1)).toBe("2026-12-31");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-03-05", "2026-03-02")).toBe(-3);
  });

  it("shifts wall-clock values across midnight", () => {
    expect(shiftLocalDateTime("2026-03-01T23:30", 45)).toBe("2026-03-02T00:15");
    expect(shiftLocalDateTime("2026-03-01T00:10", -20)).toBe("2026-02-28T23:50");
  });

  it("snaps to the nearest quarter hour", () => {
    expect(snapMinutes(7)).toBe(0);
    expect(snapMinutes(8)).toBe(15);
    expect(snapMinutes(-8)).toBe(-15);
    expect(snapMinutes(52)).toBe(45);
  });
});

describe("formatClock", () => {
  it("uses 24-hour time in Vietnamese and 12-hour time in English", () => {
    expect(formatClock("2026-03-02T09:05", "vi")).toBe("09:05");
    expect(formatClock("2026-03-02T00:30", "en")).toBe("12:30 AM");
    expect(formatClock("2026-03-02T12:00", "en")).toBe("12:00 PM");
    expect(formatClock("2026-03-02T21:45", "en")).toBe("9:45 PM");
  });
});

describe("moveSchedule", () => {
  it("moves a timed event to another day at the same time and keeps its duration", () => {
    expect(moveSchedule(standup, 3, 0, VN)).toEqual({
      allDay: false,
      startsAt: "2026-03-05T02:00:00.000Z",
      endsAt: "2026-03-05T03:30:00.000Z",
    });
  });

  it("snaps the new start time to the grid", () => {
    expect(moveSchedule(standup, 0, 52, VN)).toEqual({
      allDay: false,
      startsAt: "2026-03-02T02:45:00.000Z",
      endsAt: "2026-03-02T04:15:00.000Z",
    });
    const offGrid = event({ starts_at: "2026-03-02T02:07:00.000Z", ends_at: "2026-03-02T02:37:00.000Z" });
    expect(moveSchedule(offGrid, 0, 30, VN)).toMatchObject({ startsAt: "2026-03-02T02:30:00.000Z" });
  });

  it("can move a timed event past midnight", () => {
    expect(moveSchedule(standup, 0, 15 * 60, VN)).toMatchObject({ startsAt: "2026-03-02T17:00:00.000Z" });
  });

  it("keeps the wall-clock time when a move crosses a DST change", () => {
    // 09:00 EST on Friday 2026-03-06 -> 09:00 EDT on Monday 2026-03-09.
    const meeting = event({ starts_at: "2026-03-06T14:00:00.000Z", ends_at: "2026-03-06T15:00:00.000Z" });
    expect(moveSchedule(meeting, 3, 0, NY)).toEqual({
      allDay: false,
      startsAt: "2026-03-09T13:00:00.000Z",
      endsAt: "2026-03-09T14:00:00.000Z",
    });
  });

  it("moves an all-day event by whole days and keeps its length", () => {
    expect(moveSchedule(holiday, -2, 0, VN)).toEqual({ allDay: true, startDate: "2026-02-28", endDate: "2026-03-01" });
  });

  it("returns null when nothing changes", () => {
    expect(moveSchedule(standup, 0, 0, VN)).toBeNull();
    expect(moveSchedule(standup, 0, 6, VN)).toBeNull();
    expect(moveSchedule(holiday, 0, 0, VN)).toBeNull();
    expect(moveSchedule(event({}), 1, 0, VN)).toBeNull();
  });
});

describe("resizeSchedule", () => {
  it("sets a snapped end time on the given day", () => {
    expect(resizeSchedule(standup, "2026-03-02", 12 * 60 + 8, VN)).toEqual({
      allDay: false,
      startsAt: "2026-03-02T02:00:00.000Z",
      endsAt: "2026-03-02T05:15:00.000Z",
    });
  });

  it("keeps the event at least 15 minutes long", () => {
    expect(resizeSchedule(standup, "2026-03-02", 8 * 60, VN)).toMatchObject({ endsAt: "2026-03-02T02:15:00.000Z" });
  });

  it("allows ending at midnight", () => {
    expect(resizeSchedule(standup, "2026-03-02", 24 * 60, VN)).toMatchObject({ endsAt: "2026-03-02T17:00:00.000Z" });
  });

  it("ignores all-day events and unchanged ends", () => {
    expect(resizeSchedule(holiday, "2026-03-02", 600, VN)).toBeNull();
    expect(resizeSchedule(standup, "2026-03-02", 10 * 60 + 30, VN)).toBeNull();
  });
});

describe("resolveDrag", () => {
  it("combines day and minute movement in the time grid", () => {
    const schedule = resolveDrag(
      standup,
      "move",
      { day: "2026-03-02", minute: 9 * 60 + 20 },
      { day: "2026-03-04", minute: 11 * 60 + 20 },
      VN,
    );
    expect(schedule).toMatchObject({ startsAt: "2026-03-04T04:00:00.000Z", endsAt: "2026-03-04T05:30:00.000Z" });
  });

  it("only changes the day when either point is outside a time column", () => {
    const schedule = resolveDrag(
      standup,
      "move",
      { day: "2026-03-02", minute: null },
      { day: "2026-03-03", minute: 600 },
      VN,
    );
    expect(schedule).toMatchObject({ startsAt: "2026-03-03T02:00:00.000Z" });
  });

  it("never gives an all-day event a time", () => {
    const schedule = resolveDrag(
      holiday,
      "move",
      { day: "2026-03-02", minute: null },
      { day: "2026-03-05", minute: 600 },
      VN,
    );
    expect(schedule).toEqual({ allDay: true, startDate: "2026-03-05", endDate: "2026-03-06" });
  });

  it("resizes within the day the drag started on", () => {
    const schedule = resolveDrag(
      standup,
      "resize",
      { day: "2026-03-02", minute: 630 },
      { day: "2026-03-03", minute: 720 },
      VN,
    );
    expect(schedule).toMatchObject({ endsAt: "2026-03-02T05:00:00.000Z" });
    expect(
      resolveDrag(standup, "resize", { day: "2026-03-02", minute: 630 }, { day: "2026-03-02", minute: null }, VN),
    ).toBeNull();
  });
});

describe("applySchedule and reschedulePayload", () => {
  it("rewrites only the schedule columns", () => {
    const moved = applySchedule(standup, { allDay: true, startDate: "2026-03-09", endDate: "2026-03-09" });
    expect(moved).toMatchObject({
      all_day: true,
      start_date: "2026-03-09",
      starts_at: null,
      ends_at: null,
      title: "t",
    });
  });

  it("sends the rendered version for the concurrency check", () => {
    expect(reschedulePayload(holiday, { allDay: true, startDate: "2026-03-09", endDate: "2026-03-10" })).toEqual({
      id: "1",
      expectedUpdatedAt: "2026-03-01T00:00:00.123456+00:00",
      allDay: true,
      startDate: "2026-03-09",
      endDate: "2026-03-10",
    });
  });
});

describe("layoutDay", () => {
  const at = (id: string, start: string, end: string) =>
    event({ id, starts_at: `2026-03-02T${start}:00+07:00`, ends_at: `2026-03-02T${end}:00+07:00` });

  const minDisplayMinutes = 25;

  it("places overlapping events side by side and leaves separate ones full width", () => {
    const segments = layoutDay(
      [at("a", "09:00", "10:00"), at("b", "09:30", "11:00"), at("c", "10:00", "10:30"), at("d", "13:00", "14:00")],
      "2026-03-02",
      VN,
      minDisplayMinutes,
    );
    const byId = Object.fromEntries(segments.map((s) => [s.event.id, s]));
    expect(byId.a).toMatchObject({ startMinute: 540, endMinute: 600, column: 0, columns: 2 });
    expect(byId.b).toMatchObject({ column: 1, columns: 2 });
    expect(byId.c).toMatchObject({ column: 0, columns: 2 });
    expect(byId.d).toMatchObject({ column: 0, columns: 1 });
  });

  it("keeps adjacent short events from covering each other without splitting adjacent hour-long events", () => {
    const segments = layoutDay(
      [at("a", "09:00", "09:15"), at("b", "09:15", "09:30"), at("c", "10:00", "11:00"), at("d", "11:00", "12:00")],
      "2026-03-02",
      VN,
      minDisplayMinutes,
    );
    expect(segments).toMatchObject([
      { startMinute: 540, endMinute: 565, column: 0, columns: 2 },
      { startMinute: 555, endMinute: 580, column: 1, columns: 2 },
      { column: 0, columns: 1 },
      { column: 0, columns: 1 },
    ]);
  });

  it("clips events that span midnight and marks which part holds the real start and end", () => {
    const overnight = event({ id: "n", starts_at: "2026-03-01T22:00:00+07:00", ends_at: "2026-03-02T02:00:00+07:00" });
    expect(layoutDay([overnight], "2026-03-01", VN, minDisplayMinutes)[0]).toMatchObject({
      startMinute: 1320,
      endMinute: 1440,
      isStart: true,
      isEnd: false,
    });
    expect(layoutDay([overnight], "2026-03-02", VN, minDisplayMinutes)[0]).toMatchObject({
      startMinute: 0,
      endMinute: 120,
      isStart: false,
      isEnd: true,
    });
  });

  it("skips all-day events and events that end exactly at midnight of the day", () => {
    const before = event({ id: "x", starts_at: "2026-03-01T23:00:00+07:00", ends_at: "2026-03-02T00:00:00+07:00" });
    expect(layoutDay([holiday, before], "2026-03-02", VN, minDisplayMinutes)).toEqual([]);
    expect(layoutDay([before], "2026-03-01", VN, minDisplayMinutes)[0]).toMatchObject({ endMinute: 1440, isEnd: true });
  });
});
