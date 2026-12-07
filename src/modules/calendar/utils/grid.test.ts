import { describe, expect, it } from "vitest";
import type { CalendarEventRow } from "@/types/database";
import { daysIn, groupEventsByDay, parseCalendarParams, shiftDate, visibleRange } from "./grid";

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
  updated_at: "",
  ...over,
});

describe("shiftDate", () => {
  it("clamps month-end overflow", () => {
    expect(shiftDate("2026-01-31", "month", 1)).toBe("2026-02-28");
    expect(shiftDate("2028-01-31", "month", 1)).toBe("2028-02-29");
    expect(shiftDate("2026-03-31", "month", -1)).toBe("2026-02-28");
  });
  it("moves by day and week across year boundaries", () => {
    expect(shiftDate("2026-12-31", "day", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-01-03", "week", -1)).toBe("2025-12-27");
  });
});

describe("visibleRange", () => {
  it("builds a Monday-start week", () => {
    expect(visibleRange("2026-02-12", "week", 1)).toEqual({ from: "2026-02-09", to: "2026-02-15" });
  });
  it("builds a Sunday-start week", () => {
    expect(visibleRange("2026-02-12", "week", 0)).toEqual({ from: "2026-02-08", to: "2026-02-14" });
  });
  it("pads the month grid to whole weeks", () => {
    const range = visibleRange("2026-02-12", "month", 1);
    expect(range).toEqual({ from: "2026-01-26", to: "2026-03-01" });
    expect(daysIn(range)).toHaveLength(35);
  });
});

describe("parseCalendarParams", () => {
  it("falls back to month view and today for bad input", () => {
    expect(parseCalendarParams({ view: "bogus", date: "2026-02-30" }, "2026-02-15")).toEqual({
      view: "month",
      date: "2026-02-15",
    });
  });
});

describe("groupEventsByDay", () => {
  const range = { from: "2026-03-01", to: "2026-03-07" };
  it("buckets timed events by local day, not UTC day", () => {
    // 20:00 UTC on Mar 1 is 03:00 on Mar 2 in Vietnam.
    const grouped = groupEventsByDay(
      [event({ starts_at: "2026-03-01T20:00:00Z", ends_at: "2026-03-01T21:00:00Z" })],
      range,
      "Asia/Ho_Chi_Minh",
    );
    expect([...grouped.keys()]).toEqual(["2026-03-02"]);
  });
  it("spreads all-day events over each day and clips to the range", () => {
    const grouped = groupEventsByDay(
      [event({ all_day: true, start_date: "2026-02-27", end_date: "2026-03-02" })],
      range,
      "Asia/Ho_Chi_Minh",
    );
    expect([...grouped.keys()].sort()).toEqual(["2026-03-01", "2026-03-02"]);
  });
  it("lists all-day events before timed ones", () => {
    const grouped = groupEventsByDay(
      [
        event({ id: "timed", starts_at: "2026-03-01T02:00:00Z", ends_at: "2026-03-01T03:00:00Z" }),
        event({ id: "allday", all_day: true, start_date: "2026-03-01", end_date: "2026-03-01" }),
      ],
      range,
      "Asia/Ho_Chi_Minh",
    );
    expect(grouped.get("2026-03-01")?.map((e) => e.id)).toEqual(["allday", "timed"]);
  });
});
